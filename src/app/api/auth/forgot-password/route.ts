import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { getClientIp } from '@/lib/rbac';
import { logAudit } from '@/lib/audit';
import { checkDurableRateLimit } from '@/lib/rate-limit';
import { sendEmail } from '@/lib/email-service';

export const dynamic = 'force-dynamic';

const CANONICAL_HAB_ORIGIN = 'https://hab.touratbhutan.info';

function buildPasswordResetUrl(token: string) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  let origin = CANONICAL_HAB_ORIGIN;
  if (configuredUrl) {
    try {
      const configured = new URL(configuredUrl);
      if (
        configured.protocol === 'https:' &&
        configured.hostname.toLowerCase() === 'hab.touratbhutan.info' &&
        !configured.port
      ) {
        origin = configured.origin;
      }
    } catch {
      // Ignore malformed/internal values and use HAB's canonical public origin.
    }
  }

  const url = new URL('/auth/reset-password', origin);
  url.searchParams.set('token', token);
  return url.toString();
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    // All callers are subject to the same limit, including requests with test headers.
    {
      const rl = await checkDurableRateLimit(`pwd-reset:${ip}`, 5, 15 * 60);
      if (!rl.success) {
        return NextResponse.json(
          { success: false, error: 'Too many password reset requests. Please try again in 15 minutes.' },
          { status: 429 }
        );
      }
    }

    const body = await req.json();
    const email = body.email?.trim()?.toLowerCase();

    if (!email) {
      return NextResponse.json(
        { success: false, error: 'Email address is required.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    let rawToken: string | null = null;

    if (user && user.status === 'ACTIVE') {
      rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const tokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour validity

      await prisma.user.update({
        where: { id: user.id },
        data: {
          resetTokenHash: tokenHash,
          resetTokenExpiry: tokenExpiry,
        },
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: user.id,
        actorIdentifier: user.email,
        actorIp: ip,
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        details: { expiryMinutes: 60 },
      });
      const resetUrl = buildPasswordResetUrl(rawToken);
      await sendEmail({
        to: user.email,
        subject: 'Reset your HAB password',
        body: `Use this link to choose a new password: ${resetUrl}\n\nThe link expires in one hour. If you did not request a password reset, you can ignore this email.`,
        templateKey: 'password_reset', auditEntityType: 'User', auditEntityId: user.id,
      }).catch(() => {});
    }

    // Always return success message to prevent user/email enumeration
    return NextResponse.json({
      success: true,
      message: 'If this email belongs to an active account, you will receive a password reset link. If it does not arrive, contact HAB.',
      // Expose resetToken for automated test suite when running in development/test
      ...(process.env.NODE_ENV !== 'production' || process.env.ENABLE_TEST_TOKENS === 'true'
        ? { testToken: rawToken, ...(rawToken ? { testResetUrl: buildPasswordResetUrl(rawToken) } : {}) }
        : {}),
    });
  } catch (err: any) {
    console.error('Error handling forgot-password request:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error processing request.' },
      { status: 500 }
    );
  }
}
