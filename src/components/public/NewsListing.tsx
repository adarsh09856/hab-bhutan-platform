'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import SectionEditBadge from '@/components/public/SectionEditBadge';
import { useLanguage } from '@/context/LanguageContext';
import { NEWS_CATEGORIES, NEWS_NOTICE_CATEGORIES, NEWS_SUBCATEGORIES, normalizeNewsCategory, newsCategoryPath, type NewsNoticeCategory } from '@/lib/news-categories';
import { eventDateKey, eventIsUpcoming } from '@/lib/event-dates';

export default function NewsListing({ category }: { category?: NewsNoticeCategory }) {
  const { t, language } = useLanguage();
  const [newsList, setNewsList] = useState<any[]>([]);
  const [savedCategories, setSavedCategories] = useState<string[]>([...NEWS_CATEGORIES]);
  const [savedSubCategories, setSavedSubCategories] = useState<string[]>([...NEWS_SUBCATEGORIES]);
  const [categoryIntros, setCategoryIntros] = useState<Record<string, string>>({});
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [newsState, setNewsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [eventsState, setEventsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedKind, setSelectedKind] = useState<string>('');
  const [selectedSubCategory, setSelectedSubCategory] = useState('');

  useEffect(() => {
    setNewsState('loading');
    setNewsList([]);
    setSelectedKind('');
    setSelectedSubCategory('');
    fetch(category ? `/api/news?view=cards&category=${encodeURIComponent(category)}` : '/api/news?view=cards', { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok || data?.success === false) throw new Error('News unavailable');
        return data;
      })
      .then((d) => {
        if (Array.isArray(d?.categories)) setSavedCategories(d.categories);
        if (Array.isArray(d?.subCategories)) setSavedSubCategories(d.subCategories);
        if (d?.categoryIntros && typeof d.categoryIntros === 'object' && !Array.isArray(d.categoryIntros)) setCategoryIntros(d.categoryIntros);
        if (Array.isArray(d?.articles)) {
          setNewsList(d.articles.map((a: any) => ({
              id: a.id,
              slug: a.slug || a.id,
              kind: normalizeNewsCategory(a.kind) || 'Notice',
              kindDz: a.kindDz || '',
              subCategory: a.subCategory || '',
              title: a.title,
              titleDz: a.titleDz || '',
              blurb: a.blurb || a.summary || '',
              blurbDz: a.blurbDz || '',
              published_at: a.dateString || a.published_at || '',
              image_path: a.image_path || '',
          })));
        }
        setNewsState('ready');
      })
      .catch(() => setNewsState('error'));

    fetch('/api/events', { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok || data?.success === false) throw new Error('Events unavailable');
        return data;
      })
      .then((d) => {
        const upcoming = (Array.isArray(d?.events) ? d.events : [])
          .filter((event: any) => !!eventDateKey(event.startDate) && eventIsUpcoming(event))
          .sort((a: any, b: any) => String(eventDateKey(a.startDate)).localeCompare(String(eventDateKey(b.startDate))));
        setEventsList(upcoming);
        setEventsState('ready');
      })
      .catch(() => setEventsState('error'));
  }, [category]);

  const displayKind = (n: any) => language === 'dz' ? (n.kindDz || n.kind) : n.kind;
  const displayTitle = (n: any) => language === 'dz' ? (n.titleDz || n.title) : n.title;
  const displayBlurb = (n: any) => language === 'dz' ? (n.blurbDz || n.blurb) : n.blurb;
  const savedCategoryIntro = category ? categoryIntros[category]?.trim() : '';
  const defaultCategoryIntro = category === 'Vacancies'
    ? 'Vacancy notices and opportunities at HAB.'
    : category === 'Announcements'
      ? 'Official notices and announcements from HAB.'
      : '';
  const kinds = Array.from(new Set([...savedCategories, ...newsList.map((n) => n.kind)])).filter(Boolean);

  const categoryArticles = category || !selectedKind
    ? newsList
    : newsList.filter((n) => n.kind === selectedKind);
  const subCategories = Array.from(new Set([...savedSubCategories, ...categoryArticles.map((n) => n.subCategory)])).filter(Boolean);
  const filtered = selectedSubCategory ? categoryArticles.filter((n) => n.subCategory === selectedSubCategory) : categoryArticles;

  return (
    <main id="main">
      <section className="section relative" data-hab-section="news">
        <SectionEditBadge label={category || 'News & Stories'} studioHref={category ? `/admin/content?category=${category}` : '/admin/content'} sectionType="news" />
        <p className="crumbs">
          <Link href="/">{t('nav.home', 'Home')}</Link> / <Link href="/news">{t('news.title', 'News & events')}</Link>{category && ` / ${category}`}
        </p>
        <h1 className="display display--page">{category || t('news.title', 'News & events')}</h1>
        <p className="lede">{savedCategoryIntro || defaultCategoryIntro || t('news.subtitle', 'Stay informed, stay empowered.')}</p>

        <nav aria-label="News & Events categories" className="flex flex-wrap gap-3 mt-6">
          <Link className="btn btn--outline" href="/news" aria-current={!category ? 'page' : undefined}>All news</Link>
          {NEWS_NOTICE_CATEGORIES.map((name) => <Link key={name} className="btn btn--outline" href={newsCategoryPath(name)} aria-current={category === name ? 'page' : undefined}>{name}</Link>)}
          <Link className="btn btn--outline" href="/events">Events</Link>
        </nav>

        <div className="newsrow" style={{ marginTop: 34 }}>
          {/* Left: Articles List */}
          <div>
            <div className="filterbar filterbar--slim">
              <label className="visually-hidden" htmlFor="newsFilter">
                {t('news.category', 'Category')}
              </label>
              {!category && <select
                className="input"
                id="newsFilter"
                value={selectedKind}
                onChange={(e) => { setSelectedKind(e.target.value); setSelectedSubCategory(''); }}
              >
                <option value="">{t('news.all_categories', 'All categories')}</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>}
              {subCategories.length > 0 && <>
                <label className="visually-hidden" htmlFor="newsSubCategory">Sub-category</label>
                <select className="input" id="newsSubCategory" value={selectedSubCategory} onChange={(e) => setSelectedSubCategory(e.target.value)}>
                  <option value="">All sub-categories</option>
                  {subCategories.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </>}
              <span className="craft__count" id="newsCount" style={{ margin: 0, alignSelf: 'center' }}>
                {filtered.length} {filtered.length === 1 ? t('news.post_singular', 'post') : t('news.post_plural', 'posts')}
              </span>
            </div>

            <div className="newslist" id="newsList" data-cms-repeat>
              {filtered.map((n, idx) => {
                const slug = n.slug || n.id || `post-${idx}`;
                const imgSrc = n.image_path || '/assets/photos/image-unavailable.svg';

                return (
                  <article key={slug} className="newsitem" id={`news-${slug}`} data-cms-item data-hab-record-key={`news:${n.id || slug}`}>
                    <Link href={`/news/${slug}`} className="block relative" style={{ minHeight: 190 }}>
                      <figure className="frame frame--wide16 has-image" data-cms-img data-hab-gallery="news" data-hab-gallery-id={n.id} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 190, overflow: 'hidden' }}>
                        <Image
                          src={imgSrc}
                          alt={n.image_path ? displayTitle(n) : ''}
                          fill
                          sizes="(max-width: 768px) 100vw, 260px"
                          style={{ objectFit: 'cover' }}
                          onError={(event) => {
                            const image = event.currentTarget;
                            const fallback = '/assets/photos/image-unavailable.svg';
                            if (image.dataset.habFallback === 'true') return;
                            image.dataset.habFallback = 'true';
                            image.src = fallback;
                          }}
                        />
                      </figure>
                    </Link>

                    <div className="newsitem__body">
                      <div className="news__meta">
                      <span className="tag">{displayKind(n)}</span>
                        {n.subCategory && <span className="tag">{n.subCategory}</span>}
                        {n.published_at && <span className="news__date">{n.published_at}</span>}
                      </div>
                      <h2 className="newsitem__title">
                        <Link href={`/news/${slug}`}>{displayTitle(n)}</Link>
                      </h2>
                      <p className="newsitem__blurb">{displayBlurb(n)}</p>
                      <Link className="news__more" href={`/news/${slug}`}>
                        {t('news.read_more', 'Read more →')}
                      </Link>
                    </div>
                  </article>
                );
              })}
              {filtered.length === 0 && (
                <div className="panel" role={newsState === 'error' ? 'alert' : 'status'}>
                  <p className="panel__body">
                    {newsState === 'loading'
                      ? (language === 'dz' ? 'གསར་འགྱུར་འཚོལ་བཞིན་ཡོད།' : 'Loading updates…')
                      : newsState === 'error'
                        ? (language === 'dz' ? 'གསར་འགྱུར་ད་ལྟ་ལྟ་མི་ཚུགས།' : 'News is temporarily unavailable.')
                        : category === 'Vacancies'
                          ? 'There are no published vacancy notices yet. Please check back for future opportunities.'
                          : category === 'Announcements'
                            ? 'There are no published announcements yet. Please check back for future updates.'
                            : (language === 'dz' ? 'གསར་འགྱུར་ད་ལྟ་མེད།' : 'No published updates yet.')}
                  </p>
                  {newsState === 'ready' && category && (
                    <Link className="link-accent" href="/news">Browse all News & Events →</Link>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Sidebar */}
          <aside className="newsaside">
            <div className="newsaside__block">
              <div className="newsaside__head">
                <h2 className="newsaside__title">{t('news.upcoming_events', 'Upcoming events')}</h2>
                <Link className="link-accent" href="/events">
                  {t('news.all_events', 'All events →')}
                </Link>
              </div>
              <div id="newsEvents">
                {eventsList.slice(0, 4).map((e, idx) => (
                  <Link key={e.key || e.id || idx} className="eventrow" href={e.url || `/events/${e.key || e.id}`}>
                    <span className="eventrow__date">
                      <strong>{e.day}</strong>
                      <span>{e.mon}</span>
                    </span>
                    <span className="eventrow__body">
                      <span className="eventrow__title clamp-2">{language === 'dz' ? (e.titleDz || e.title) : e.title}</span>
                      <span className="eventrow__place clamp-1">{language === 'dz' ? (e.locationDz || e.venueDz || e.placeDz || e.place) : e.place}</span>
                    </span>
                  </Link>
                ))}
                {eventsList.length === 0 && (
                  <p className="newsaside__body">
                    {eventsState === 'loading'
                      ? (language === 'dz' ? 'བྱུང་རིམ་འཚོལ་བཞིན་ཡོད།' : 'Loading events…')
                      : eventsState === 'error'
                        ? (language === 'dz' ? 'བྱུང་རིམ་ད་ལྟ་ལྟ་མི་ཚུགས།' : 'Events are temporarily unavailable.')
                        : (language === 'dz' ? 'མ་འོངས་པའི་བྱུང་རིམ་བཀོད་མི་འདུག' : 'No upcoming events are listed yet.')}
                  </p>
                )}
              </div>
            </div>

            <div className="newsaside__block newsaside__block--dark">
              <h2 className="newsaside__title newsaside__title--light">{t('news.publications', 'Reports & publications')}</h2>
              <p className="newsaside__body">
                {t('news.publications_blurb', 'Annual reports, audited accounts, sector studies and the Zorig Chusum catalogue — free to download.')}
              </p>
              <Link className="link-brass" href="/publications">
                {t('news.browse_reports', 'Browse all reports')}
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
