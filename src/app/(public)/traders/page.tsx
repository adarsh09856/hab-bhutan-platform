import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<{
  q?: string;
}>;

export default async function TradersPage({ searchParams }: { searchParams: SearchParams }) {
  const { q = '' } = await searchParams;
  const params = new URLSearchParams({ directory: '1' });
  if (q.trim()) params.set('q', q.trim());
  redirect(`/outlets?${params.toString()}`);
}
