import type { Metadata } from 'next';
import ResetPasswordForm from './ResetPasswordForm';
import { publicPageMetadata } from '@/lib/public-metadata';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = publicPageMetadata(
  '/auth/reset-password',
  'Set your member password',
  'Create a secure password for your HAB member portal.',
  { noIndex: true },
);

type SearchParams = Promise<{ token?: string | string[] }>;

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] || '' : params.token || '';

  return (
    <main id="main" className="w-full max-w-[720px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16" data-hab-section="password-reset">
      <header className="mb-7 sm:mb-9">
        <h1 className="font-marcellus text-3xl sm:text-4xl leading-tight text-[#33261F]">Set your password</h1>
        <p className="mt-3 max-w-[60ch] text-sm sm:text-[15px] leading-6 text-[#6B5A4C]">
          Create a secure password to activate your HAB member portal.
        </p>
      </header>
      <ResetPasswordForm token={token} />
    </main>
  );
}
