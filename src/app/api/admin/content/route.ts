import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requirePermission, getClientIp } from '@/lib/rbac';
import { logAudit } from '@/lib/audit';
import { moveToRecycleBin } from '@/lib/recycle-bin';
import { normalizeNewsCategory } from '@/lib/news-categories';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requirePermission(req, 'content:view');

    const [news, publications, governance] = await Promise.all([
      prisma.newsArticle.findMany({
        orderBy: { createdAt: 'desc' },
      }),
      prisma.publication.findMany({
        orderBy: { year: 'desc' },
      }),
      prisma.governanceRecord.findMany({
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    const newsMapped = news.map((n: any) => {
      let image_path = typeof n.imageUrl === 'string' ? n.imageUrl.trim() : '';
      let cleanContent = n.content || '';
      if (cleanContent.includes('<!-- HAB_COVER_IMAGE:')) {
        const match = cleanContent.match(/<!-- HAB_COVER_IMAGE:\s*(.*?)\s*-->/);
        if (match) {
          image_path = match[1];
          cleanContent = cleanContent.replace(/<!-- HAB_COVER_IMAGE:\s*(.*?)\s*-->\s*/, '');
        }
      }
      return {
        ...n,
        image_path,
        content: cleanContent,
      };
    });

    return NextResponse.json({
      success: true,
      news: newsMapped,
      publications,
      governance,
    });
  } catch (err: any) {
    console.error('Error fetching admin content:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error fetching content.' },
      { status: err.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, ...data } = body;
    const ip = getClientIp(req);

    if (type === 'NEWS') {
      const session = await requirePermission(req, 'content:create');
      if (!data.title) {
        return NextResponse.json({ success: false, error: 'Article title is required.' }, { status: 400 });
      }

      let finalContent = data.content || '';
      if (data.image_path) {
        finalContent = `<!-- HAB_COVER_IMAGE: ${data.image_path} -->\n` + finalContent;
      }

      const article = await prisma.newsArticle.create({
        data: {
          kind: normalizeNewsCategory(data.kind || data.category) || 'Programs',
          kindDz: data.kindDz || null,
          subCategory: data.subCategory || null,
          title: data.title.trim(),
          titleDz: data.titleDz || null,
          dateString: data.dateString || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          blurb: data.blurb || data.excerpt || '',
          blurbDz: data.blurbDz || null,
          content: finalContent || null,
          contentDz: data.contentDz || null,
          documentUrl: data.documentUrl || null,
          documentType: data.documentType || 'PDF',
          documentTitle: data.documentTitle || null,
          imageUrl: data.image_path || data.imageUrl || null,
          isPublished: data.isPublished !== undefined ? Boolean(data.isPublished) : true,
        },
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'NEWS_ARTICLE_CREATED',
        entityType: 'NewsArticle',
        entityId: article.id,
        details: { title: article.title, kind: article.kind },
      });

      return NextResponse.json({ success: true, item: article });
    }

    if (type === 'PUBLICATION') {
      const session = await requirePermission(req, 'content:create');
      if (!data.title) {
        return NextResponse.json({ success: false, error: 'Publication title is required.' }, { status: 400 });
      }

      const pub = await prisma.publication.create({
        data: {
          kind: data.kind || data.category || 'Annual report',
          kindDz: data.kindDz || null,
          title: data.title.trim(),
          titleDz: data.titleDz || null,
          year: Number(data.year) || new Date().getFullYear(),
          metaDetails: data.metaDetails || 'PDF · Document',
          metaDetailsDz: data.metaDetailsDz || null,
          summaryDz: data.summaryDz || null,
          fileUrl: data.fileUrl || null,
          isFeatured: Boolean(data.isFeatured),
        },
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'PUBLICATION_CREATED',
        entityType: 'Publication',
        entityId: pub.id,
        details: { title: pub.title, year: pub.year },
      });

      return NextResponse.json({ success: true, item: pub });
    }

    if (type === 'GOVERNANCE') {
      const session = await requirePermission(req, 'governance:create');
      if (!data.roleTitle || !data.individualName) {
        return NextResponse.json(
          { success: false, error: 'Role title and individual name are required.' },
          { status: 400 }
        );
      }

      const gov = await prisma.governanceRecord.create({
        data: {
          category: data.category || 'SECRETARIAT',
          roleTitle: data.roleTitle.trim(),
          individualName: data.individualName.trim(),
          chapterOrNote: data.chapterOrNote?.trim() || '',
          sortOrder: Number(data.sortOrder) || 0,
        },
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'GOVERNANCE_RECORD_CREATED',
        entityType: 'GovernanceRecord',
        entityId: gov.id,
        details: { roleTitle: gov.roleTitle, individualName: gov.individualName },
      });

      return NextResponse.json({ success: true, item: gov });
    }

    return NextResponse.json({ success: false, error: 'Invalid content type.' }, { status: 400 });
  } catch (err: any) {
    console.error('Error creating content item:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error creating content.' },
      { status: err.statusCode || 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, id, ...data } = body;
    const ip = getClientIp(req);

    if (!type || !id) {
      return NextResponse.json({ success: false, error: 'Content type and id are required.' }, { status: 400 });
    }

    if (type === 'NEWS') {
      const session = await requirePermission(req, 'content:edit');
      const updateData: any = {};
      if (data.title) updateData.title = data.title.trim();
      if (data.titleDz !== undefined) updateData.titleDz = data.titleDz || null;
      if (data.kind || data.category) updateData.kind = normalizeNewsCategory(data.kind || data.category);
      if (data.kindDz !== undefined) updateData.kindDz = data.kindDz || null;
      if (data.subCategory !== undefined) updateData.subCategory = data.subCategory;
      if (data.dateString) updateData.dateString = data.dateString;
      if (data.blurb !== undefined || data.excerpt !== undefined) updateData.blurb = data.blurb ?? data.excerpt;
      if (data.blurbDz !== undefined) updateData.blurbDz = data.blurbDz || null;
      if (data.contentDz !== undefined) updateData.contentDz = data.contentDz || null;
      if (data.isPublished !== undefined) updateData.isPublished = Boolean(data.isPublished);
      if (data.documentUrl !== undefined) updateData.documentUrl = data.documentUrl;
      if (data.documentType !== undefined) updateData.documentType = data.documentType;
      if (data.documentTitle !== undefined) updateData.documentTitle = data.documentTitle;
      if (data.imageUrl !== undefined || data.image_path !== undefined) updateData.imageUrl = data.imageUrl || data.image_path;

      if (data.content !== undefined || data.image_path !== undefined) {
        let contentToSave = data.content !== undefined ? data.content : '';
        if (data.content === undefined && data.image_path) {
          const existing = await prisma.newsArticle.findUnique({ where: { id } });
          contentToSave = existing?.content || '';
        }
        contentToSave = contentToSave.replace(/<!-- HAB_COVER_IMAGE:\s*(.*?)\s*-->\s*/g, '');
        if (data.image_path) {
          contentToSave = `<!-- HAB_COVER_IMAGE: ${data.image_path} -->\n` + contentToSave;
        }
        updateData.content = contentToSave;
      }

      const updated = await prisma.newsArticle.update({
        where: { id },
        data: updateData,
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'NEWS_ARTICLE_UPDATED',
        entityType: 'NewsArticle',
        entityId: id,
        details: { changes: updateData },
      });

      return NextResponse.json({ success: true, item: updated });
    }

    if (type === 'PUBLICATION') {
      const session = await requirePermission(req, 'content:edit');
      const updateData: any = {};
      if (data.title) updateData.title = data.title.trim();
      if (data.titleDz !== undefined) updateData.titleDz = data.titleDz || null;
      if (data.kind || data.category) updateData.kind = data.kind || data.category;
      if (data.kindDz !== undefined) updateData.kindDz = data.kindDz || null;
      if (data.year !== undefined) updateData.year = Number(data.year);
      if (data.metaDetails) updateData.metaDetails = data.metaDetails;
      if (data.metaDetailsDz !== undefined) updateData.metaDetailsDz = data.metaDetailsDz || null;
      if (data.summaryDz !== undefined) updateData.summaryDz = data.summaryDz || null;
      if (data.fileUrl !== undefined) updateData.fileUrl = data.fileUrl;
      if (data.isFeatured !== undefined) updateData.isFeatured = Boolean(data.isFeatured);

      const updated = await prisma.publication.update({
        where: { id },
        data: updateData,
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'PUBLICATION_UPDATED',
        entityType: 'Publication',
        entityId: id,
        details: { changes: updateData },
      });

      return NextResponse.json({ success: true, item: updated });
    }

    if (type === 'GOVERNANCE') {
      const session = await requirePermission(req, 'governance:edit');
      const updateData: any = {};
      if (data.category) updateData.category = data.category;
      if (data.roleTitle) updateData.roleTitle = data.roleTitle.trim();
      if (data.individualName) updateData.individualName = data.individualName.trim();
      if (data.chapterOrNote !== undefined) updateData.chapterOrNote = data.chapterOrNote.trim();
      if (data.sortOrder !== undefined) updateData.sortOrder = Number(data.sortOrder);

      const updated = await prisma.governanceRecord.update({
        where: { id },
        data: updateData,
      });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'GOVERNANCE_RECORD_UPDATED',
        entityType: 'GovernanceRecord',
        entityId: id,
        details: { changes: updateData },
      });

      return NextResponse.json({ success: true, item: updated });
    }

    return NextResponse.json({ success: false, error: 'Invalid content type.' }, { status: 400 });
  } catch (err: any) {
    console.error('Error updating content item:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error updating content.' },
      { status: err.statusCode || 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let type = searchParams.get('type');
    let id = searchParams.get('id');

    if (!type || !id) {
      try {
        const body = await req.json();
        type = body.type;
        id = body.id;
      } catch {
        // body empty
      }
    }

    if (!type || !id) {
      return NextResponse.json({ success: false, error: 'Content type and id are required.' }, { status: 400 });
    }

    const ip = getClientIp(req);

    if (type === 'NEWS') {
      const session = await requirePermission(req, 'content:delete');
      const article = await prisma.newsArticle.findUnique({ where: { id } });
      if (!article) return NextResponse.json({ success: false, error: 'Article not found.' }, { status: 404 });

      await moveToRecycleBin({
        entityType: 'NEWS',
        originalId: article.id,
        itemTitle: article.title,
        itemData: article,
        deletedBy: session.email,
        reason: 'Deleted by administrator from News Studio',
      });

      await prisma.newsArticle.delete({ where: { id } });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'NEWS_ARTICLE_DELETED',
        entityType: 'NewsArticle',
        entityId: id,
        details: { title: article.title },
      });

      return NextResponse.json({ success: true, message: `Article '${article.title}' moved to Recycle Bin.` });
    }

    if (type === 'PUBLICATION') {
      const session = await requirePermission(req, 'content:delete');
      const pub = await prisma.publication.findUnique({ where: { id } });
      if (!pub) return NextResponse.json({ success: false, error: 'Publication not found.' }, { status: 404 });

      await moveToRecycleBin({
        entityType: 'DOCUMENT',
        originalId: pub.id,
        itemTitle: pub.title,
        itemData: pub,
        deletedBy: session.email,
        reason: 'Deleted by administrator from Publications Studio',
      });

      await prisma.publication.delete({ where: { id } });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'PUBLICATION_DELETED',
        entityType: 'Publication',
        entityId: id,
        details: { title: pub.title },
      });

      return NextResponse.json({ success: true, message: `Publication '${pub.title}' moved to Recycle Bin.` });
    }

    if (type === 'GOVERNANCE') {
      const session = await requirePermission(req, 'governance:delete');
      const gov = await prisma.governanceRecord.findUnique({ where: { id } });
      if (!gov) return NextResponse.json({ success: false, error: 'Governance record not found.' }, { status: 404 });

      await prisma.governanceRecord.delete({ where: { id } });

      await logAudit({
        actorType: 'STAFF',
        actorId: session.id,
        actorIdentifier: session.email,
        actorIp: ip,
        action: 'GOVERNANCE_RECORD_DELETED',
        entityType: 'GovernanceRecord',
        entityId: id,
        details: { roleTitle: gov.roleTitle, individualName: gov.individualName },
      });

      return NextResponse.json({ success: true, message: `Governance record '${gov.roleTitle}' deleted.` });
    }

    return NextResponse.json({ success: false, error: 'Invalid content type.' }, { status: 400 });
  } catch (err: any) {
    console.error('Error deleting content item:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error deleting content.' },
      { status: err.statusCode || 500 }
    );
  }
}

export const PUT = PATCH;

