import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/rbac';
import { logAudit } from '@/lib/audit';
import { CRAFTS } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: { memberProfile: true },
  });

  if (!dbUser || !dbUser.memberProfile) {
    return NextResponse.json({ success: true, products: [] });
  }

  const products = await prisma.product.findMany({
    where: { makerMemberId: dbUser.memberProfile.id },
    include: { craft: true },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ success: true, products });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: { memberProfile: true },
  });

  if (!dbUser || !dbUser.memberProfile) {
    return NextResponse.json({ error: 'Artisan profile required to submit craft products' }, { status: 403 });
  }

  const body = await req.json();
  const { name, craftKey, priceUSD, priceBTN, stock, description, dimensions, materials, imageUrl } = body;
  const selectedCraftKey = typeof craftKey === 'string' ? craftKey.trim() : '';
  const normalizedCraftKey = selectedCraftKey.toLocaleLowerCase();
  const canonicalCraftKey = CRAFTS.find((craft) =>
    craft.key.toLocaleLowerCase() === normalizedCraftKey || craft.id.toLocaleLowerCase() === normalizedCraftKey
  )?.key || selectedCraftKey;

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanDescription = typeof description === 'string' ? description.trim() : '';
  const parsedPriceUSD = Number(priceUSD);
  const parsedStock = Number(stock);

  if (!cleanName || !canonicalCraftKey || !cleanDescription) {
    return NextResponse.json({ error: 'Name, craft category, price, and description are required' }, { status: 400 });
  }
  if (!Number.isFinite(parsedPriceUSD) || parsedPriceUSD <= 0) {
    return NextResponse.json({ error: 'Enter a valid price greater than zero.' }, { status: 400 });
  }
  if (!Number.isSafeInteger(parsedStock) || parsedStock < 1) {
    return NextResponse.json({ error: 'Enter a whole-number initial stock of at least one.' }, { status: 400 });
  }

  try {
    // Product.craftKey is a foreign key to Craft.key. Resolve against the live
    // catalogue and never create or seed a Craft as a side effect of submission.
    const craft = await prisma.craft.findFirst({
      where: { key: canonicalCraftKey, isActive: true },
      select: { key: true },
    });
    if (!craft) {
      return NextResponse.json({ error: 'Choose an active craft tradition from the catalogue.' }, { status: 400 });
    }

    // Generate unique product code
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const code = `HAB-${canonicalCraftKey.slice(0, 3).toUpperCase()}-${randomSuffix}`;

    const product = await prisma.product.create({
      data: {
        code,
        name: cleanName,
        craftKey: craft.key,
        makerMemberId: dbUser.memberProfile.id,
        region: dbUser.memberProfile.dzongkhag || 'Thimphu',
        priceUSD: parsedPriceUSD,
        stock: parsedStock,
        description: cleanDescription,
        images: [{ url: typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : '/assets/photos/product-hhb01.jpg', role: 'primary' }],
        status: 'PENDING_APPROVAL',
      },
      include: { craft: true },
    });

    await logAudit({
      actorType: 'MEMBER',
      actorId: user.id,
      actorIdentifier: user.email,
      action: 'CRAFT_PRODUCT_SUBMITTED_FOR_REVIEW',
      entityType: 'Product',
      entityId: product.id,
      details: { code, name: product.name },
    });

    return NextResponse.json({ success: true, product }, { status: 201 });
  } catch (err: any) {
    if (err?.code === 'P2003') {
      return NextResponse.json({ error: 'The selected craft is no longer available. Refresh the craft list and try again.' }, { status: 409 });
    }
    return NextResponse.json({ error: err.message || 'Product submission failed' }, { status: 500 });
  }
}
