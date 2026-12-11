import type { Metadata } from 'next';
import OutletsBrowser from '@/components/public/OutletsBrowser';
import SectionEditBadge from '@/components/public/SectionEditBadge';
import { getPublicTraderSearchData } from '@/lib/public-traders';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trader & Outlet Directory · Handicrafts Association of Bhutan',
  description: 'Find HAB outlets and current accredited traders by shop, craft, product, or dzongkhag.',
};

export default async function TradersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const traderData = await getPublicTraderSearchData(q);

  return (
    <div className="relative">
      <SectionEditBadge label="Trader Directory" studioHref="/admin/traders" sectionType="outlets" />
      <OutletsBrowser
        initialOutlets={[]}
        initialTraders={traderData.traders}
        tradersUnavailable={traderData.tradersUnavailable}
        clusters={[]}
        initialQuery={q}
        searchResultsOnly
        directoryMode="traders"
      />
    </div>
  );
}
