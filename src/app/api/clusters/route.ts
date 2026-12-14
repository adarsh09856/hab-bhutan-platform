import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { unpackPublicCluster } from '@/lib/public-clusters';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const key = searchParams.get('key');

    if (key) {
      const cluster = await prisma.clusterRecord.findUnique({
        where: { key },
      });
      if (cluster) {
        return NextResponse.json({ success: true, cluster: unpackPublicCluster(cluster) });
      }
      return NextResponse.json({ success: true, cluster: null });
    }

    const clusters = await prisma.clusterRecord.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    const res = NextResponse.json({ success: true, clusters: clusters.map(unpackPublicCluster) });
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.headers.set('Pragma', 'no-cache');
    res.headers.set('Expires', '0');
    return res;
  } catch {
    return NextResponse.json({ success: false, error: 'Cluster directory temporarily unavailable.' }, { status: 503 });
  }
}
