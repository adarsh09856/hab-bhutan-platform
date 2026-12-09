import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { requirePermission, getClientIp } from '@/lib/rbac';
import { logAudit } from '@/lib/audit';
import { sendMembershipStatusEmail } from '@/lib/email-service';
import {
  getAllFallbackApplications,
  updateFallbackApplication,
  updateFallbackApplicationStatus,
  deleteFallbackApplication,
} from '@/lib/application-store';

export const dynamic = 'force-dynamic';

const CANONICAL_HAB_ORIGIN = 'https://hab.touratbhutan.info';

function getCanonicalHabOrigin() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl) {
    try {
      const configured = new URL(configuredUrl);
      if (
        configured.protocol === 'https:' &&
        configured.hostname.toLowerCase() === 'hab.touratbhutan.info' &&
        !configured.port
      ) {
        return configured.origin;
      }
    } catch {
      // Fall back to HAB's canonical public origin for malformed/internal URLs.
    }
  }
  return CANONICAL_HAB_ORIGIN;
}

function buildMemberActivationUrl(token: string) {
  const url = new URL('/auth/reset-password', getCanonicalHabOrigin());
  url.searchParams.set('token', token);
  return url.toString();
}

export async function GET(req: NextRequest) {
  try {
    await requirePermission(req, 'applications:view');

    let dbApplications: any[] = [];
    try {
      dbApplications = await prisma.membershipApplication.findMany({
        include: {
          reviewer: {
            select: { id: true, name: true, email: true },
          },
        },
        orderBy: { submittedAt: 'desc' },
      });
    } catch (dbErr: any) {
      console.warn('[admin/applications] DB read error, using fallback store:', dbErr.message);
    }

    const applicantCids = [...new Set(dbApplications.map((application) => String(application.cidNumber || '').trim()).filter(Boolean))];
    const memberAccounts = applicantCids.length
      ? await prisma.member.findMany({
          where: { cidNumber: { in: applicantCids }, status: 'VERIFIED' },
          include: { user: { select: { email: true } } },
        }).catch(() => [])
      : [];
    const memberByCid = new Map<string, (typeof memberAccounts)[number]>();
    for (const member of memberAccounts) {
      const key = String(member.cidNumber || '').trim();
      if (key && (!memberByCid.has(key) || (!memberByCid.get(key)?.userId && member.userId))) memberByCid.set(key, member);
    }
    const withEnrollment = (application: any) => {
      const member = memberByCid.get(String(application.cidNumber || '').trim());
      return {
        ...application,
        enrolledMemberId: member?.id || null,
        memberRegNumber: member?.regNumber || null,
        memberUserId: member?.userId || null,
        memberAccountEmail: member?.user?.email || null,
      };
    };

    const fallbackApps = getAllFallbackApplications();
    const existingIds = new Set(dbApplications.map((a) => a.id));
    const merged = dbApplications.map(withEnrollment);

    for (const fa of fallbackApps) {
      if (!existingIds.has(fa.id)) {
        merged.push(withEnrollment({
          ...fa,
          submittedAt: new Date(fa.submittedAt),
          reviewedAt: fa.reviewedAt ? new Date(fa.reviewedAt) : null,
          updatedAt: new Date(fa.updatedAt),
          reviewer: null,
        }));
      }
    }

    // Sort descending by submittedAt
    merged.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

    return NextResponse.json({
      success: true,
      applications: merged,
    });
  } catch (err: any) {
    console.error('Error fetching membership applications:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error fetching applications.' },
      { status: err.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requirePermission(req, 'applications:create');
    const body = await req.json();
    const {
      applicantName,
      email,
      phone,
      cidNumber,
      businessLicense,
      craftKey,
      dzongkhag,
      villageGewog,
      yearsPractising,
      planTier,
      paymentMethod,
    } = body;

    if (!applicantName || !email || !phone || !cidNumber || !craftKey || !dzongkhag) {
      return NextResponse.json(
        { success: false, error: 'Applicant name, email, phone, CID, craft, and dzongkhag are required.' },
        { status: 400 }
      );
    }

    const cleanCID = String(cidNumber).replace(/\D/g, '');
    if (cleanCID.length !== 11) {
      return NextResponse.json(
        { success: false, error: 'Bhutan Citizenship ID (CID) must be exactly 11 digits.' },
        { status: 400 }
      );
    }

    const application = await prisma.membershipApplication.create({
      data: {
        applicantName: applicantName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        cidNumber: cleanCID,
        businessLicense: businessLicense?.trim() || null,
        craftKey,
        dzongkhag,
        villageGewog: villageGewog?.trim() || 'Central',
        yearsPractising: yearsPractising ? parseInt(yearsPractising, 10) : 5,
        planTier: planTier || 'ACTIVE_SECTOR_MEMBER',
        paymentMethod: paymentMethod || 'CARD',
        status: 'PENDING',
      },
    });

    const ip = getClientIp(req);
    await logAudit({
      actorType: 'STAFF',
      actorId: session.id,
      actorIdentifier: session.email,
      actorIp: ip,
      action: 'MEMBERSHIP_APPLICATION_LOGGED_MANUALLY',
      entityType: 'MembershipApplication',
      entityId: application.id,
      details: {
        applicantName: application.applicantName,
        email: application.email,
        cidNumber: application.cidNumber,
        craftKey: application.craftKey,
      },
    });

    return NextResponse.json({
      success: true,
      application,
    });
  } catch (err: any) {
    console.error('Error logging paper application:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error logging application.' },
      { status: err.statusCode || 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, status, reviewerNotes, rejectionReason, ...editFields } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Application id is required.' },
        { status: 400 }
      );
    }

    const isProfileEdit = Object.keys(editFields).length > 0 && !status;
    if (!isProfileEdit && !status) {
      return NextResponse.json(
        { success: false, error: 'Application status or profile changes are required.' },
        { status: 400 }
      );
    }

    // Authorize before looking up the submitted ID. Otherwise a caller could
    // distinguish real application IDs from missing ones via 404 responses.
    let session;
    if (isProfileEdit) {
      session = await requirePermission(req, 'applications:edit');
    } else if (status === 'APPROVED') {
      session = await requirePermission(req, 'applications:approve');
    } else if (status === 'REJECTED') {
      session = await requirePermission(req, 'applications:reject');
      if (!rejectionReason || !rejectionReason.trim()) {
        return NextResponse.json(
          { success: false, error: 'A formal rejection reason is mandatory when rejecting an application.' },
          { status: 400 }
        );
      }
    } else {
      session = await requirePermission(req, 'applications:review');
    }

    const updateData: any = {};
    if (isProfileEdit) {
      if (editFields.applicantName !== undefined) updateData.applicantName = String(editFields.applicantName).trim();
      if (editFields.email !== undefined) updateData.email = String(editFields.email).trim().toLowerCase();
      if (editFields.phone !== undefined) updateData.phone = String(editFields.phone).trim();
      if (editFields.craftKey !== undefined) updateData.craftKey = editFields.craftKey;
      if (editFields.dzongkhag !== undefined) updateData.dzongkhag = editFields.dzongkhag;
      if (editFields.villageGewog !== undefined) updateData.villageGewog = String(editFields.villageGewog).trim();
      if (editFields.yearsPractising !== undefined) updateData.yearsPractising = parseInt(editFields.yearsPractising, 10);
      if (editFields.planTier !== undefined) updateData.planTier = editFields.planTier;
      if (editFields.businessLicense !== undefined) updateData.businessLicense = String(editFields.businessLicense).trim() || null;

      if (editFields.cidNumber !== undefined) {
        const cleanCID = String(editFields.cidNumber).replace(/\D/g, '');
        if (cleanCID.length !== 11) {
          return NextResponse.json(
            { success: false, error: 'Bhutan Citizenship ID (CID) must be exactly 11 digits.' },
            { status: 400 }
          );
        }
        updateData.cidNumber = cleanCID;
      }
    }

    let application = await prisma.membershipApplication.findUnique({ where: { id } }).catch(() => null);
    const fallbackApp = getAllFallbackApplications().find((a) => a.id === id);
    const ip = getClientIp(req);

    if (!application && fallbackApp && isProfileEdit) {
      const updatedFallback = updateFallbackApplication(id, updateData);
      if (!updatedFallback) throw new Error('Fallback application could not be updated.');
      await logAudit({
        actorType: 'STAFF', actorId: session.id, actorIdentifier: session.email, actorIp: ip,
        action: 'MEMBERSHIP_APPLICATION_EDITED', entityType: 'MembershipApplication', entityId: id,
        details: { previous: { applicantName: fallbackApp.applicantName, cidNumber: fallbackApp.cidNumber, email: fallbackApp.email }, changes: updateData, storage: 'fallback' },
      });
      return NextResponse.json({ success: true, application: updatedFallback });
    }

    if (!application && fallbackApp && status === 'UNDER_REVIEW') {
      const updatedFallback = updateFallbackApplicationStatus(id, status, reviewerNotes, rejectionReason);
      await logAudit({ actorType: 'STAFF', actorId: session.id, actorIdentifier: session.email, actorIp: ip, action: 'MEMBERSHIP_APPLICATION_REVIEWED', entityType: 'MembershipApplication', entityId: id, details: { status, storage: 'fallback' } });
      const emailDelivery = fallbackApp.status !== status && updatedFallback ? await sendMembershipStatusEmail({ application: updatedFallback, status: 'UNDER_REVIEW' }) : null;
      return NextResponse.json({ success: true, application: updatedFallback, emailDelivery });
    }

    // Promote fallback submissions before final decisions so approvals still
    // create the linked Member/User records through the same database transaction.
    if (!application && fallbackApp && (status === 'APPROVED' || status === 'REJECTED')) {
      if (fallbackApp.status === 'APPROVED' || fallbackApp.status === 'REJECTED') {
        return NextResponse.json({ success: false, error: `This fallback application is already finalized (${fallbackApp.status}) and cannot be processed again.` }, { status: 400 });
      }
      application = await prisma.membershipApplication.create({
        data: {
          id: fallbackApp.id, applicantName: fallbackApp.applicantName, email: fallbackApp.email, phone: fallbackApp.phone,
          cidNumber: fallbackApp.cidNumber, businessLicense: fallbackApp.businessLicense || null, craftKey: fallbackApp.craftKey,
          dzongkhag: fallbackApp.dzongkhag, villageGewog: fallbackApp.villageGewog, yearsPractising: fallbackApp.yearsPractising,
          planTier: fallbackApp.planTier, paymentMethod: fallbackApp.paymentMethod, uploadedDocUrl: fallbackApp.uploadedDocUrl || null,
          uploadedCidUrl: fallbackApp.uploadedCidUrl || null, reviewerNotes: fallbackApp.reviewerNotes || null, status: 'PENDING',
        },
      });
    }

    if (!application) {
      return NextResponse.json({ success: false, error: 'Membership application not found.' }, { status: 404 });
    }

    if (status === 'APPROVED' && ['APPROVED', 'REJECTED'].includes(application.status)) {
      return NextResponse.json({ success: false, error: `This application is already finalized (${application.status}).` }, { status: 409 });
    }

    // MODE 1: Profile/Data Correction
    if (isProfileEdit) {
      const updated = await prisma.membershipApplication.update({ where: { id }, data: updateData });
      await logAudit({
        actorType: 'STAFF', actorId: session.id, actorIdentifier: session.email, actorIp: ip,
        action: 'MEMBERSHIP_APPLICATION_EDITED', entityType: 'MembershipApplication', entityId: id,
        details: { previous: { applicantName: application.applicantName, cidNumber: application.cidNumber, email: application.email }, changes: updateData },
      });
      return NextResponse.json({ success: true, application: updated });
    }

    // MODE 2: Status Review (APPROVE / REJECT / UNDER_REVIEW)

    // Atomic Approval & Enrolment Transaction
    if (status === 'APPROVED') {
      const result = await prisma.$transaction(async (tx) => {
        // 1. Update application status
        const updatedApp = await tx.membershipApplication.update({
          where: { id },
          data: {
            status: 'APPROVED',
            reviewerId: session.id,
            reviewerNotes: reviewerNotes || 'Approved by secretariat reviewer.',
            reviewedAt: new Date(),
          },
        });

        // 2. Resolve member role
        const memberRole = await tx.role.findFirst({
          where: { slug: 'member', status: 'ACTIVE' },
        });

        if (!memberRole) {
          throw new Error('Member role not found in system. Ensure roles are seeded.');
        }

        // 3. Provision or link user account with secure activation token + temporary credentials
        const tempPassword = crypto.randomBytes(9).toString('base64url');
        const tempPasswordHash = bcrypt.hashSync(tempPassword, 10);
        const activationToken = crypto.randomBytes(32).toString('hex');
        const activationTokenHash = crypto.createHash('sha256').update(activationToken).digest('hex');
        const activationTokenExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days onboarding link

        const existingUser = await tx.user.findUnique({
          where: { email: application.email },
          include: { memberProfile: { select: { id: true } } },
        });
        if (existingUser && (existingUser.roleId !== memberRole.id || existingUser.memberProfile)) {
          throw Object.assign(new Error('This email already belongs to another site account or enrolled member. Review the applicant email before approval.'), { statusCode: 409 });
        }
        const user = existingUser
          ? await tx.user.update({
              where: { id: existingUser.id },
              data: {
                passwordHash: tempPasswordHash,
                mustChangePassword: true,
                resetTokenHash: activationTokenHash,
                resetTokenExpiry: activationTokenExpiry,
                sessionVersion: { increment: 1 },
              },
            })
          : await tx.user.create({ data: {
            email: application.email,
            name: application.applicantName,
            passwordHash: tempPasswordHash,
            roleId: memberRole.id,
            status: 'ACTIVE',
            mustChangePassword: true,
            resetTokenHash: activationTokenHash,
            resetTokenExpiry: activationTokenExpiry,
          } });

        // 4. Provision authenticated Member enterprise record
        const memberCount = await tx.member.count();
        const regNumber = `HAB-2026-${100 + memberCount + 1}`;

        const newMember = await tx.member.create({
          data: {
            name: application.applicantName,
            craftKey: application.craftKey,
            dzongkhag: application.dzongkhag,
            joinYear: 2026,
            regNumber,
            tier: application.planTier,
            status: 'VERIFIED',
            bio: `Master craftsman practising ${application.craftKey} with ${application.yearsPractising} years of experience in ${application.dzongkhag} (${application.villageGewog}).`,
            cidNumber: application.cidNumber,
            businessLicense: application.businessLicense,
            userId: user.id,
            duesExpiryDate: new Date('2026-12-31'),
          },
        });

        return { updatedApp, newMember, user, tempPassword, activationToken };
      });

      // 5. Audit Logging (applicant approval + member creation + credential issuance)
      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'MEMBERSHIP_APPLICATION_APPROVED',
        entityType: 'MembershipApplication',
        entityId: id,
        details: {
          applicantName: application.applicantName,
          cidNumber: application.cidNumber,
          assignedRegNumber: result.newMember.regNumber,
          reviewerNotes,
        },
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'MEMBER_ENROLLED_FROM_APPLICATION',
        entityType: 'Member',
        entityId: result.newMember.id,
        details: {
          regNumber: result.newMember.regNumber,
          userId: result.user.id,
          email: result.user.email,
        },
      });

      // Credential issuance audit log (NEVER log plaintext password)
      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'MEMBER_CREDENTIALS_ISSUED',
        entityType: 'User',
        entityId: result.user.id,
        details: {
          memberId: result.newMember.id,
          userEmail: result.user.email,
          issuedAt: new Date().toISOString(),
        },
      });

      const activationLink = buildMemberActivationUrl(result.activationToken);
      const emailResult = await sendMembershipStatusEmail({
        application: result.updatedApp,
        status: 'APPROVED',
        regNumber: result.newMember.regNumber,
        activationUrl: activationLink,
      });

      return NextResponse.json({
        success: true,
        message: 'Application approved and member enterprise successfully enrolled.',
        application: result.updatedApp,
        member: result.newMember,
        activation: {
          email: result.user.email,
          activationToken: result.activationToken,
          activationLink,
          validDays: 7,
        },
        tempCredentials: {
          email: result.user.email,
          temporaryPassword: result.tempPassword,
          activationToken: result.activationToken,
          activationLink,
        },
        emailDelivery: emailResult,
      });
    }

    // Rejection or Under Review update
    const updatedApp = await prisma.membershipApplication.update({
      where: { id },
      data: {
        status,
        reviewerId: session.id,
        reviewerNotes: reviewerNotes || null,
        rejectionReason: rejectionReason || null,
        reviewedAt: new Date(),
      },
    });

    await logAudit({
      actorType: 'STAFF',
      actorId: session.id,
      actorIdentifier: session.email,
      actorIp: ip,
      action: `MEMBERSHIP_APPLICATION_${status}`,
      entityType: 'MembershipApplication',
      entityId: id,
      details: {
        applicantName: application.applicantName,
        cidNumber: application.cidNumber,
        rejectionReason: rejectionReason || null,
        reviewerNotes: reviewerNotes || null,
      },
    });

    if (['REJECTED', 'UNDER_REVIEW'].includes(status) && application.status !== status) {
      const emailResult = await sendMembershipStatusEmail({
        application: updatedApp,
        status,
        rejectionReason: rejectionReason || 'Documentation could not be verified at this time.',
      });
      return NextResponse.json({ success: true, application: updatedApp, emailDelivery: emailResult });
    }

    return NextResponse.json({
      success: true,
      application: updatedApp,
    });
  } catch (err: any) {
    console.error('Error reviewing application:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error reviewing application.' },
      { status: err.statusCode || 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await requirePermission(req, 'applications:delete');
    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await req.json();
        id = body.id;
      } catch {
        // query empty, body not JSON
      }
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Application id is required for deletion.' },
        { status: 400 }
      );
    }

    let application = await prisma.membershipApplication.findUnique({
      where: { id },
    }).catch(() => null);

    const fallbackApp = getAllFallbackApplications().find((a) => a.id === id);

    if (!application && !fallbackApp) {
      return NextResponse.json(
        { success: false, error: 'Membership application not found.' },
        { status: 404 }
      );
    }

    const appStatus = application?.status || fallbackApp?.status;
    const appName = application?.applicantName || fallbackApp?.applicantName || 'Applicant';

    // Safety guard: only unfinalized applications can be deleted
    if (appStatus === 'APPROVED' || appStatus === 'REJECTED') {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete finalized application (${appStatus}). Decisions are legally auditable association records.`,
        },
        { status: 400 }
      );
    }

    if (application) {
      await prisma.membershipApplication.delete({ where: { id } }).catch(() => null);
    }
    deleteFallbackApplication(id);

    const ip = getClientIp(req);
    await logAudit({
      actorType: 'STAFF',
      actorId: session.id,
      actorIdentifier: session.email,
      actorIp: ip,
      action: 'MEMBERSHIP_APPLICATION_DELETED',
      entityType: 'MembershipApplication',
      entityId: id,
      details: {
        applicantName: appName,
        cidNumber: application?.cidNumber || fallbackApp?.cidNumber || '',
        email: application?.email || fallbackApp?.email || '',
        statusAtDeletion: appStatus,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Application for '${appName}' successfully purged.`,
    });
  } catch (err: any) {
    console.error('Error deleting application:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error deleting application.' },
      { status: err.statusCode || 500 }
    );
  }
}
