import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import { outletImages, clusterImages } from '@/lib/reference-images';
import { cleanOutletGalleryMarker, displayOutletGallery, hasOutletGalleryMarker, readOutletGallery } from '@/lib/outlet-gallery';
import OutletsBrowser from '@/components/public/OutletsBrowser';
import SectionEditBadge from '@/components/public/SectionEditBadge';
import { bhutanDayStartUtc } from '@/lib/trader-expiry';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Outlets, Markets & Clusters · Handicrafts Association of Bhutan',
  description: 'Physical outlets, verified markets and artisan clusters across Bhutan validated by HAB.',
};

async function getOutletsData() {
  try {
    const dbOutlets = await prisma.outletRecord.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    const dbClusters = await prisma.clusterRecord.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    const outlets = dbOutlets.map(o => {
          let note = o.note || '';
          let imageUrl: string | undefined = undefined;
          if (note.includes('<!-- HAB_IMAGE:')) {
            const match = note.match(/<!--\s*HAB_IMAGE:\s*(.*?)\s*-->/);
            if (match) {
              imageUrl = match[1].trim();
              note = note.replace(/<!--\s*HAB_IMAGE:\s*[\s\S]*?-->/g, '').trim();
            }
          }
          return {
            key: o.key,
            type: o.type,
            name: o.name,
            name_dz: o.nameDz,
            sort_order: o.sortOrder,
            is_featured: o.isFeatured,
            place: o.place,
            place_dz: o.placeDz,
            note: cleanOutletGalleryMarker(note),
            note_dz: o.noteDz,
            description: o.description,
            description_dz: o.descriptionDz,
            long_description: o.longDescription,
            long_description_dz: o.longDescriptionDz,
            hours: o.hours,
            hours_dz: o.hoursDz,
            stalls: o.stalls || '',
            stalls_dz: o.stallsDz || '',
            crafts_on_site: o.craftsOnSite || '',
            crafts_on_site_dz: o.craftsOnSiteDz || '',
            payment: o.payment || '',
            payment_dz: o.paymentDz || '',
            getting_there: o.gettingThere || '',
            getting_there_dz: o.gettingThereDz || '',
            facilities: o.facilities || '',
            facilities_dz: o.facilitiesDz || '',
            imageUrl: imageUrl || outletImages[o.key],
            galleryImages: displayOutletGallery(o.key, readOutletGallery(o.note), hasOutletGalleryMarker(o.note)),
          };
        });

    const clusters = dbClusters.map(c => {
          let visitor_note = c.visitorNote || undefined;
          let imageUrl: string | undefined = undefined;
          if (visitor_note && visitor_note.includes('<!-- HAB_IMAGE:')) {
            const match = visitor_note.match(/<!--\s*HAB_IMAGE:\s*(.*?)\s*-->/);
            if (match) {
              imageUrl = match[1].trim();
              visitor_note = visitor_note.replace(/<!--\s*HAB_IMAGE:\s*[\s\S]*?-->/g, '').trim() || undefined;
            }
          }
          return {
            key: c.key,
            name: c.name,
            craft_key: c.craftKey,
            dzongkhag: c.dzongkhag,
            members: c.members,
            established: c.established,
            is_featured: c.isFeatured,
            sort_order: c.sortOrder,
            summary: c.summary,
            story: c.story,
            visitor_note,
            imageUrl: imageUrl || clusterImages[c.key],
          };
        });

    return { outlets, clusters, unavailable: false };
  } catch {
    return { outlets: [], clusters: [], unavailable: true };
  }
}

async function getTraderSearchData(query: string) {
  try {
    const rows = await prisma.traderRecord.findMany({
      where: { isVisible: true, expiresAt: { gte: bhutanDayStartUtc() } },
      select: {
        id: true,
        slug: true,
        shopName: true,
        dzongkhag: true,
        town: true,
        address: true,
        shortDescription: true,
        description: true,
        craftKeys: true,
        productTypes: true,
        bannerUrl: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { shopName: 'asc' }],
    });
    const needle = query.trim().toLowerCase();
    const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    const matches = rows.filter((row) => !needle || [
      row.shopName, row.dzongkhag, row.town, row.address, row.shortDescription, row.description,
      ...strings(row.craftKeys), ...strings(row.productTypes),
    ].some((value) => String(value || '').toLowerCase().includes(needle)));
    return {
      traders: matches.map((row) => ({
        id: row.id,
        slug: row.slug,
        shopName: row.shopName,
        dzongkhag: row.dzongkhag,
        town: row.town,
        shortDescription: row.shortDescription,
        craftKeys: strings(row.craftKeys),
        productTypes: strings(row.productTypes),
        bannerUrl: row.bannerUrl,
      })),
      tradersUnavailable: false,
    };
  } catch {
    return { traders: [], tradersUnavailable: true };
  }
}

export default async function OutletsPage({ searchParams }: { searchParams: Promise<{ q?: string; directory?: string }> }) {
  const { q = '', directory = '' } = await searchParams;
  const [{ outlets, clusters, unavailable }, traderData] = await Promise.all([
    getOutletsData(),
    directory === '1' ? getTraderSearchData(q) : Promise.resolve({ traders: [], tradersUnavailable: false }),
  ]);
  return (
    <div className="relative">
      <SectionEditBadge label="Markets & Outlets" studioHref="/admin/clusters-outlets" sectionType="outlets" />
      <OutletsBrowser initialOutlets={outlets} initialTraders={traderData.traders} tradersUnavailable={traderData.tradersUnavailable} clusters={clusters} unavailable={unavailable} initialQuery={q} searchResultsOnly={directory === '1'} />
    </div>
  );
}
