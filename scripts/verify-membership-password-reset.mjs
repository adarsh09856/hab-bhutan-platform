import nextEnv from '@next/env';
import { PrismaClient } from '@prisma/client';
import { SignJWT } from 'jose';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';

nextEnv.loadEnvConfig(process.cwd(), true);

const prisma = new PrismaClient();
const baseUrl = process.env.QUICK_EDIT_TEST_URL || 'http://127.0.0.1:3034';
const parsedUrl = new URL(baseUrl);
if (!['127.0.0.1', 'localhost', '::1'].includes(parsedUrl.hostname)) {
  throw new Error('Safety check: this verification script only runs against a loopback test server.');
}
const databaseUrl = process.env.DATABASE_URL || '';
if (!databaseUrl) throw new Error('Safety check: DATABASE_URL must point to an isolated test database.');
const parsedDatabaseUrl = new URL(databaseUrl);
const databaseHost = parsedDatabaseUrl.hostname;
if (!['127.0.0.1', 'localhost', '::1'].includes(databaseHost)) {
  throw new Error('Safety check: this verification script only runs against a loopback test database.');
}
const databaseName = decodeURIComponent(parsedDatabaseUrl.pathname.replace(/^\/+/, ''));
if (!/(^|[-_])(test|verify|verification)([-_]|$)/i.test(databaseName)) {
  throw new Error('Safety check: the database name must explicitly identify a test or verification database.');
}

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const permissions = ['applications:view', 'users:edit'];
const roleSlug = `codex_member_reset_${suffix.replace(/[^a-z0-9]/gi, '_')}`;
const cidNumber = String(Date.now()).slice(-11);
let role;
let memberRole;
let actor;
let memberUser;
let member;
let application;
let approvalApplication;
let approvalUser;
let approvalMember;
let trader;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(path, token, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Cookie: `hab_session=${token}` } : {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

async function createToken(user, userRole, mustChangePassword = false) {
  return new SignJWT({
    user: {
      id: user.id,
      userId: user.id,
      email: user.email,
      name: user.name,
      roleId: userRole.id,
      role: userRole.slug,
      roleSlug: userRole.slug,
      roleVersion: userRole.version,
      roleStatus: userRole.status,
      permissions,
      sessionVersion: user.sessionVersion,
      mustChangePassword,
    },
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
}

try {
  assert(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32, 'Local JWT_SECRET is missing or too short.');
  const craft = await prisma.craft.findFirst({ select: { key: true } });
  assert(craft, 'No craft exists in the local test database.');

  trader = await prisma.traderRecord.create({
    data: {
      slug: `codex-test-trader-${suffix}`,
      shopName: 'Temporary HAB Verification Trader',
      registrationNumber: `TEST-TRADER-${suffix}`,
      dzongkhag: 'Thimphu',
      town: 'Thimphu',
      address: 'Temporary isolated verification record.',
      shortDescription: 'Temporary trader used only for isolated route verification.',
      description: 'Temporary trader verification record; never a public production listing.',
      craftKeys: [craft.key],
      productTypes: ['Test product'],
      expiresAt: new Date('2030-12-31T00:00:00Z'),
      isVisible: true,
    },
  });
  const traderResults = await fetch(`${baseUrl}/traders?q=Thimphu`);
  const traderHtml = await traderResults.text();
  assert(traderResults.ok && traderHtml.includes(trader.shopName), 'Trader search did not display the matching published trader record.');
  const unrelatedTraderResults = await fetch(`${baseUrl}/traders?q=Paro`);
  const unrelatedTraderHtml = await unrelatedTraderResults.text();
  assert(unrelatedTraderResults.ok && !unrelatedTraderHtml.includes(trader.shopName), 'Trader search included a record that did not match the query.');
  assert(!traderHtml.includes('traderDirectorySearch'), 'The trader result page unexpectedly rendered a duplicate search box.');

  role = await prisma.role.create({ data: { name: 'Temporary member password reset verification', slug: roleSlug, permissions: [...permissions, 'applications:approve'] } });
  memberRole = await prisma.role.create({ data: { name: 'Temporary member verification role', slug: 'member', permissions: [] } });
  actor = await prisma.user.create({
    data: { email: `codex-reset-actor-${suffix}@example.invalid`, name: 'Temporary Reset Test Actor', passwordHash: 'not-used', roleId: role.id },
  });
  const token = await createToken(actor, role);

  memberUser = await prisma.user.create({
    data: {
      email: `codex-reset-member-${suffix}@example.invalid`,
      name: 'Temporary Enrolled Member',
      passwordHash: bcrypt.hashSync('old-test-password', 12),
      roleId: memberRole.id,
    },
  });
  const staleMemberToken = await createToken(memberUser, memberRole);
  member = await prisma.member.create({
    data: {
      name: 'Temporary Enrolled Member',
      craftKey: craft.key,
      dzongkhag: 'Thimphu',
      joinYear: 2026,
      regNumber: `TEST-${suffix}`,
      status: 'VERIFIED',
      bio: 'Temporary local verification fixture.',
      cidNumber,
      userId: memberUser.id,
      duesExpiryDate: new Date('2027-12-31'),
    },
  });
  application = await prisma.membershipApplication.create({
    data: {
      applicantName: 'Temporary Enrolled Member',
      email: memberUser.email,
      phone: '+975-17000000',
      cidNumber,
      craftKey: craft.key,
      dzongkhag: 'Thimphu',
      villageGewog: 'Local verification only',
      yearsPractising: 1,
      planTier: 'ACTIVE_SECTOR_MEMBER',
      status: 'APPROVED',
    },
  });

  const listed = await request('/api/admin/applications', token);
  const listedApplication = listed.body.applications?.find((item) => item.id === application.id);
  assert(listed.response.ok && listedApplication?.memberUserId === memberUser.id, 'Approved membership list did not resolve its verified enrolled user account.');
  assert(listedApplication.memberAccountEmail === memberUser.email, 'Membership list did not expose the enrolled account email.');

  approvalApplication = await prisma.membershipApplication.create({
    data: {
      applicantName: 'Temporary Approval Link Member',
      email: `codex-approval-${suffix}@example.invalid`,
      phone: '+975-17000001',
      cidNumber: String(Date.now() + 1).slice(-11),
      craftKey: craft.key,
      dzongkhag: 'Thimphu',
      villageGewog: 'Isolated approval verification',
      yearsPractising: 2,
      planTier: 'ACTIVE_SECTOR_MEMBER',
      status: 'PENDING',
    },
  });
  const approval = await request('/api/admin/applications', token, {
    method: 'PATCH',
    body: JSON.stringify({ id: approvalApplication.id, status: 'APPROVED' }),
  });
  assert(approval.response.ok && approval.body.success, `Member approval failed: ${approval.body.error || approval.response.status}.`);
  assert(!approval.body.activationToken && !approval.body.activationLink && !approval.body.resetToken && !approval.body.tempCredentials, 'Member approval exposed a bearer token or password in its API response.');
  approvalUser = await prisma.user.findUnique({ where: { email: approvalApplication.email } });
  approvalMember = approvalUser ? await prisma.member.findUnique({ where: { userId: approvalUser.id } }) : null;
  assert(approvalUser?.mustChangePassword && Boolean(approvalUser.resetTokenHash) && approvalUser.resetTokenExpiry > new Date(), 'Approval did not provision a secure, expiring one-time password setup token.');
  assert(approvalMember?.status === 'VERIFIED', 'Approval did not create a verified member profile.');

  const setupToken = randomBytes(32).toString('hex');
  await prisma.user.update({
    where: { id: memberUser.id },
    data: {
      mustChangePassword: true,
      resetTokenHash: createHash('sha256').update(setupToken).digest('hex'),
      resetTokenExpiry: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  const setupPage = await request(`/auth/reset-password?token=${encodeURIComponent(setupToken)}`);
  assert(setupPage.response.ok, `Password setup link page did not load (HTTP ${setupPage.response.status}).`);
  const oldMemberAccess = await request('/api/member/products', staleMemberToken);
  assert(oldMemberAccess.response.status === 401, `An old member session remained usable after setup was required (HTTP ${oldMemberAccess.response.status}).`);

  const passwordSetup = await request('/api/auth/reset-password', null, {
    method: 'POST',
    body: JSON.stringify({ token: setupToken, newPassword: 'NewTestPassword9' }),
  });
  assert(passwordSetup.response.ok && passwordSetup.body.success, `Password setup link failed: ${passwordSetup.body.error || passwordSetup.response.status}.`);
  memberUser = await prisma.user.findUnique({ where: { id: memberUser.id } });
  assert(memberUser?.mustChangePassword === false && !memberUser?.resetTokenHash, 'Password setup did not clear the forced-reset state and one-time token.');
  assert(bcrypt.compareSync('NewTestPassword9', memberUser.passwordHash), 'Password setup did not save the selected password.');
  const signedIn = await request('/api/auth/login', null, {
    method: 'POST',
    body: JSON.stringify({ email: memberUser.email, password: 'NewTestPassword9', targetPortal: 'member' }),
  });
  assert(signedIn.response.status === 200 && signedIn.body.success, `Member could not sign in after setting the password: ${signedIn.body.error || signedIn.response.status}.`);
  const loginCookie = signedIn.response.headers.get('set-cookie') || '';
  const loginSession = loginCookie.match(/(?:^|[;,]\s*)hab_session=([^;]+)/)?.[1];
  assert(loginSession, 'Member sign-in did not issue a session cookie.');
  const signedInProducts = await request('/api/member/products', loginSession);
  assert(signedInProducts.response.ok, `Signed-in member could not access the member portal (HTTP ${signedInProducts.response.status}).`);
  const memberSessionToken = await createToken(memberUser, memberRole);
  const productSubmission = await request('/api/member/products', memberSessionToken, {
    method: 'POST',
    body: JSON.stringify({
      name: `Temporary HAB Verification Product ${suffix}`,
      craftKey: craft.key,
      priceUSD: 12,
      stock: 1,
      description: 'Temporary product used only for isolated submission verification.',
    }),
  });
  assert(productSubmission.response.status === 201 && productSubmission.body.product?.status === 'PENDING_APPROVAL', 'Member product submission did not create a pending-review record.');
  const invalidProductSubmission = await request('/api/member/products', memberSessionToken, {
    method: 'POST',
    body: JSON.stringify({ name: 'Invalid verification product', craftKey: craft.key, priceUSD: 0, stock: 1, description: 'Must be rejected.' }),
  });
  assert(invalidProductSubmission.response.status === 400, `An invalid member product was accepted (HTTP ${invalidProductSubmission.response.status}).`);
  const reusedSetupLink = await request('/api/auth/reset-password', null, {
    method: 'POST',
    body: JSON.stringify({ token: setupToken, newPassword: 'AnotherTestPassword8' }),
  });
  assert(reusedSetupLink.response.status === 400, `A used password setup link was accepted again (HTTP ${reusedSetupLink.response.status}).`);

  const reset = await request('/api/admin/users/credentials', token, {
    method: 'POST',
    body: JSON.stringify({ userId: memberUser.id, action: 'RESET_PASSWORD' }),
  });
  assert(reset.response.ok && reset.body.success, `Password reset failed: ${reset.body.error || reset.response.status}.`);
  assert(!reset.body.temporaryPassword && !reset.body.resetToken && !reset.body.resetUrl, 'Password reset exposed credentials or the bearer token in its API response.');

  const updatedUser = await prisma.user.findUnique({ where: { id: memberUser.id } });
  assert(updatedUser?.mustChangePassword === true, 'Reset did not require a password change at next sign-in.');
  assert(updatedUser?.sessionVersion === memberUser.sessionVersion + 1, 'Reset did not invalidate existing sessions.');
  assert(Boolean(updatedUser?.resetTokenHash) && updatedUser?.resetTokenExpiry instanceof Date && updatedUser.resetTokenExpiry > new Date(), 'Reset did not store a valid, hashed, expiring setup token.');
  assert(!bcrypt.compareSync('old-test-password', updatedUser.passwordHash), 'The previous password still works after reset.');

  const staleSessionAttempt = await request('/api/admin/users/credentials', staleMemberToken, {
    method: 'POST',
    body: JSON.stringify({ userId: memberUser.id, action: 'INVALID_TEST_ACTION' }),
  });
  assert(staleSessionAttempt.response.status === 401, `Pre-reset session remained usable (HTTP ${staleSessionAttempt.response.status}).`);
  const staleMemberProductAttempt = await request('/api/member/products', staleMemberToken);
  assert(staleMemberProductAttempt.response.status === 401, `A pre-reset member session still accessed products (HTTP ${staleMemberProductAttempt.response.status}).`);

  const forcedPasswordSession = await createToken(memberUser, memberRole, true);
  const forcedPasswordAccess = await request('/api/member/products', forcedPasswordSession);
  assert(forcedPasswordAccess.response.status === 401, `A forced-password session accessed the member API (HTTP ${forcedPasswordAccess.response.status}).`);

  console.log('PASS: matching trader search returns only the matching published trader; the one-time password setup link loads, sets the password, signs the member in, grants member portal access, expires on use, and revokes the old session; member product submission creates a pending-review record and rejects invalid prices; Admin reset stores a hashed expiring token, returns no password or bearer token, revokes old sessions, and blocks forced-password sessions. Temporary test records are removed in cleanup.');
} catch (error) {
  console.error(`FAIL: ${error?.message || error}`);
  process.exitCode = 1;
} finally {
  if (member) await prisma.product.deleteMany({ where: { makerMemberId: member.id } }).catch(() => {});
  if (trader) await prisma.traderRecord.deleteMany({ where: { id: trader.id } }).catch(() => {});
  if (approvalMember) await prisma.member.deleteMany({ where: { id: approvalMember.id } }).catch(() => {});
  if (member) await prisma.member.deleteMany({ where: { id: member.id } }).catch(() => {});
  if (approvalApplication) await prisma.membershipApplication.deleteMany({ where: { id: approvalApplication.id } }).catch(() => {});
  if (application) await prisma.membershipApplication.deleteMany({ where: { id: application.id } }).catch(() => {});
  const testUserIds = [actor?.id, memberUser?.id, approvalUser?.id].filter(Boolean);
  const testEntityIds = [application?.id, approvalApplication?.id, memberUser?.id, approvalUser?.id, member?.id, approvalMember?.id].filter(Boolean);
  if (testUserIds.length || testEntityIds.length) {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          ...(testUserIds.length ? [{ actorId: { in: testUserIds } }] : []),
          ...(testEntityIds.length ? [{ entityId: { in: testEntityIds } }] : []),
        ],
      },
    }).catch(() => {});
  }
  if (memberUser) await prisma.user.deleteMany({ where: { id: memberUser.id } }).catch(() => {});
  if (approvalUser) await prisma.user.deleteMany({ where: { id: approvalUser.id } }).catch(() => {});
  if (actor) await prisma.user.deleteMany({ where: { id: actor.id } }).catch(() => {});
  if (role) await prisma.role.deleteMany({ where: { id: role.id } }).catch(() => {});
  if (memberRole) await prisma.role.deleteMany({ where: { id: memberRole.id } }).catch(() => {});
  await prisma.$disconnect();
}
