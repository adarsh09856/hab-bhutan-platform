import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import { outletImages } from '@/lib/reference-images';
import { cleanOutletGalleryMarker } from '@/lib/outlet-gallery';
import type { OutletData } from '@/lib/client-data';
import OutletsBrowser from '@/components/public/OutletsBrowser';
import SectionEditBadge from '@/components/public/SectionEditBadge';
import { getPublicTraderSearchData } from '@/lib/public-traders';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trader & Outlet Directory · Handicrafts Association of Bhutan',
  description: 'Find HAB outlets and current accredited traders by shop, craft, product, or dzongkhag.',
};

async function getOutletSearchData(): Promise<{ outlets: OutletData[]; unavailable: boolean }> {
  try {
    const rows = await prisma.outletRecord.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    const outlets = rows.map((row) => {
      let note = row.note || '';
      let imageUrl = outletImages[row.key];
      const imageMatch = note.match(/<!--\s*HAB_IMAGE:\s*(.*?)\s*-->/);
      if (imageMatch) {
        imageUrl = imageMatch[1].trim();
        note = note.replace(/<!--\s*HAB_IMAGE:\s*[\s\S]*?-->/g, '').trim();
      }
      return {
        key: row.key,
        type: row.type,
        name: row.name,
        name_dz: row.nameDz,
        sort_order: row.sortOrder,
        is_featured: row.isFeatured,
        place: row.place,
        place_dz: row.placeDz,
        note: cleanOutletGalleryMarker(note),
        note_dz: row.noteDz,
        description: row.description,
        description_dz: row.descriptionDz,
        long_description: row.longDescription,
        long_description_dz: row.longDescriptionDz,
        hours: row.hours,
        hours_dz: row.hoursDz,
        stalls: row.stalls || '',
        stalls_dz: row.stallsDz || '',
        crafts_on_site: row.craftsOnSite || '',
        crafts_on_site_dz: row.craftsOnSiteDz || '',
        payment: row.payment || '',
        payment_dz: row.paymentDz || '',
        getting_there: row.gettingThere || '',
        getting_there_dz: row.gettingThereDz || '',
        facilities: row.facilities || '',
        imageUrl,
      } satisfies OutletData;
    });
    return { outlets, unavailable: false };
  } catch {
    return { outlets: [], unavailable: true };
  }
}

export default async function TradersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const [{ outlets, unavailable }, traderData] = await Promise.all([
    getOutletSearchData(),
    getPublicTraderSearchData(q),
  ]);

  return (
    <div className="relative">
      <SectionEditBadge label="Trader Directory" studioHref="/admin/traders" sectionType="outlets" />
      <OutletsBrowser
        initialOutlets={outlets}
        initialTraders={traderData.traders}
        tradersUnavailable={traderData.tradersUnavailable}
        clusters={[]}
        unavailable={unavailable}
        initialQuery={q}
        searchResultsOnly
      />
    </div>
  );
}
