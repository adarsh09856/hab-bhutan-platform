import type { Metadata } from 'next';
import Link from 'next/link';
import TraderDirectory from '@/components/public/TraderDirectory';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Accredited Traders · Handicrafts Association of Bhutan',
  description: 'Find HAB-verified shops and traders across Bhutan by shop, location, craft, or product type.',
};

type SearchParams = Promise<{
  q?: string;
  dzongkhag?: string;
  craft?: string;
  productType?: string;
  type?: string;
}>;

export default async function TradersPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return <main id="main"><section className="section" data-hab-section="trader-directory">
    <p className="crumbs"><Link href="/">Home</Link> / Accredited traders</p>
    <p className="eyebrow eyebrow--accent">Find a shop</p>
    <h1 className="display display--page">Accredited traders</h1>
    <p className="lede">Current retail traders accredited by the Handicrafts Association of Bhutan.</p>
    <TraderDirectory
      initialQuery={params.q || ''}
      initialDzongkhag={params.dzongkhag || ''}
      initialCraft={params.craft || ''}
      initialProductType={params.productType || params.type || ''}
    />
  </section></main>;
}
