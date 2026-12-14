import { NextResponse } from 'next/server';
import { listPublicPublications } from '@/lib/public-publications';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  let featuredOnly = false;
  try {
    const { searchParams } = new URL(req.url);
    featuredOnly = searchParams.get('featured') === 'true';

    const publications = await listPublicPublications(featuredOnly);

    const res = NextResponse.json({
      success: true,
      publications,
    });
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.headers.set('Pragma', 'no-cache');
    res.headers.set('Expires', '0');
    return res;
  } catch {
    const res = NextResponse.json({
      success: false,
      error: 'Publication records are temporarily unavailable.',
      publications: [],
    }, { status: 503 });
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    return res;
  }
}
