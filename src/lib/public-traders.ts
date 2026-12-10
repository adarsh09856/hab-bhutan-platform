import prisma from '@/lib/prisma';
import { bhutanDayStartUtc } from '@/lib/trader-expiry';

export async function getPublicTraderSearchData(query = '') {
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
    const needle = query.trim().toLocaleLowerCase();
    const toStrings = (value: unknown): string[] => Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string')
      : [];
    const traders = rows.filter((row) => !needle || [
      row.shopName,
      row.dzongkhag,
      row.town,
      row.address,
      row.shortDescription,
      row.description,
      ...toStrings(row.craftKeys),
      ...toStrings(row.productTypes),
    ].some((value) => String(value || '').toLocaleLowerCase().includes(needle)));

    return {
      traders: traders.map((row) => ({
        id: row.id,
        slug: row.slug,
        shopName: row.shopName,
        dzongkhag: row.dzongkhag,
        town: row.town,
        shortDescription: row.shortDescription,
        craftKeys: toStrings(row.craftKeys),
        productTypes: toStrings(row.productTypes),
        bannerUrl: row.bannerUrl,
      })),
      tradersUnavailable: false,
    };
  } catch {
    return { traders: [], tradersUnavailable: true };
  }
}
