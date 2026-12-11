import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trader Directory · Handicrafts Association of Bhutan',
  description: 'Find current HAB-accredited traders by shop, craft, product, or dzongkhag.',
};

export default async function TradersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const params = new URLSearchParams({ directory: '1' });
  if (q.trim()) params.set('q', q.trim());
  redirect(`/outlets?${params.toString()}`);
}
