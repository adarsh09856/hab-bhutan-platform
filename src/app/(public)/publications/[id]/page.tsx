import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import prisma from '@/lib/prisma';
import LocalizedRecordField from '@/components/public/LocalizedRecordField';
import { publicDocumentUrl } from '@/lib/public-documents';
import { isPublicPublicationTitle } from '@/lib/publication-visibility';

export const dynamic = 'force-dynamic';

interface PublicationPageProps {
  params: Promise<{ id: string }>;
}

async function getPublication(id: string) {
  try {
    const publication = await prisma.publication.findUnique({ where: { id } });
    return publication && isPublicPublicationTitle(publication.title) ? publication : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PublicationPageProps): Promise<Metadata> {
  const { id } = await params;
  const publication = await getPublication(id);
  if (!publication) return { title: 'Publication Not Found' };
  return {
    title: `${publication.title} · HAB Publications`,
    description: publication.metaDetails,
  };
}

export default async function PublicationPage({ params }: PublicationPageProps) {
  const { id } = await params;
  const publication = await getPublication(id);
  if (!publication) notFound();

  const fileUrl = publicDocumentUrl(publication.fileUrl);

  return (
    <main id="main">
      <section className="section relative" data-hab-section="publication-detail">
        <p className="crumbs">
          <Link href="/">Home</Link> / <Link href="/publications">Publications</Link> /{' '}
          <LocalizedRecordField as="span" english={publication.title} dzongkha={publication.titleDz} />
        </p>

        <div className="detailhero">
          <p className="eyebrow eyebrow--accent">
            <LocalizedRecordField as="span" english={publication.kind} dzongkha={publication.kindDz} /> · {publication.year}
          </p>
          <LocalizedRecordField
            as="h1"
            className="display display--page"
            english={publication.title}
            dzongkha={publication.titleDz}
          />
          <LocalizedRecordField
            as="p"
            className="lede lede--wide"
            english={publication.metaDetails}
            dzongkha={publication.metaDetailsDz}
          />
        </div>

        {publication.summaryDz && (
          <section className="longread" aria-label="Publication summary">
            <LocalizedRecordField
              as="p"
              english="A summary for this publication is available in Dzongkha."
              dzongkha={publication.summaryDz}
            />
          </section>
        )}

        <div className="ctaband" style={{ marginTop: 32 }}>
          <div>
            <h2 className="display display--panel">Publication file</h2>
            <p className="ctaband__body">
              {fileUrl ? 'Open the document attached to this publication record.' : 'No document is attached to this publication record yet.'}
            </p>
          </div>
          {fileUrl && (
            <a className="btn btn--accent" href={fileUrl} target="_blank" rel="noopener noreferrer">
              Open document ↗
            </a>
          )}
        </div>
      </section>
    </main>
  );
}
