'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

export default function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!token) {
      setError('This password link is missing its security token. Open the complete link from your email or contact the Secretariat for a new one.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ token, newPassword: password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        setError(result.error || 'This link could not be used. Request a new link from the Secretariat and try again.');
        return;
      }
      setPassword('');
      setConfirmation('');
      setComplete(true);
    } catch {
      setError('The password service is temporarily unavailable. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bg-[#FFFCF8] border border-[#E4DDD1] rounded-[14px] p-5 sm:p-8 shadow-sm">
      {complete ? (
        <div role="status" aria-live="polite">
          <h2 className="font-figtree font-bold text-lg text-[#33261F]">Password set</h2>
          <p className="mt-2 text-sm leading-6 text-[#6B5A4C]">Your HAB member portal is ready. Sign in with your email address and new password.</p>
          <Link href="/login" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[7px] bg-[#8B2E24] px-5 py-3 font-figtree text-sm font-bold text-white transition-colors hover:bg-[#6D241C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2E24]">
            Go to sign in
          </Link>
        </div>
      ) : !token ? (
        <div role="alert" aria-live="assertive">
          <h2 className="font-figtree font-bold text-lg text-[#33261F]">Password link unavailable</h2>
          <p className="mt-2 text-sm leading-6 text-[#6B5A4C]">This link is missing its security token. Open the complete link from your email or contact the Secretariat for a new one.</p>
          <Link href="/login" className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-[#8B2E24] underline underline-offset-4">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {error && <p role="alert" aria-live="assertive" className="rounded-[8px] border border-red-200 bg-red-50 p-3.5 text-sm leading-5 text-red-800">{error}</p>}
          <div>
            <label htmlFor="new-password" className="mb-1.5 block font-figtree text-[13.5px] font-bold text-[#33261F]">New password</label>
            <input
              id="new-password"
              name="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError(''); }}
              className="h-[46px] w-full rounded-[7px] border border-[#D5C9B5] bg-white px-3.5 font-figtree text-base text-[#33261F] outline-none transition-colors focus:border-[#8B2E24] focus-visible:ring-2 focus-visible:ring-[#8B2E24]/20"
              aria-describedby="password-requirement"
            />
            <p id="password-requirement" className="mt-1.5 text-xs text-[#6B5A4C]">Use at least 8 characters.</p>
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-1.5 block font-figtree text-[13.5px] font-bold text-[#33261F]">Confirm password</label>
            <input
              id="confirm-password"
              name="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmation}
              onChange={(event) => { setConfirmation(event.target.value); setError(''); }}
              className="h-[46px] w-full rounded-[7px] border border-[#D5C9B5] bg-white px-3.5 font-figtree text-base text-[#33261F] outline-none transition-colors focus:border-[#8B2E24] focus-visible:ring-2 focus-visible:ring-[#8B2E24]/20"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-[7px] bg-[#8B2E24] px-5 py-3 font-figtree text-sm font-bold text-white transition-colors hover:bg-[#6D241C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2E24] disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? 'Setting password…' : 'Set password'}
          </button>
          <p className="text-center text-xs leading-5 text-[#6B5A4C]">
            Already set up? <Link href="/login" className="font-semibold text-[#8B2E24] underline underline-offset-4">Sign in</Link>
          </p>
        </form>
      )}
    </section>
  );
}
