'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MapPin, Clock, Search, ChevronDown, ChevronUp, Sparkles, Filter } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import OutletGallery from '@/components/public/OutletGallery';
import type { OutletData } from '@/lib/client-data';
import { resolveOutletText } from '@/lib/outlet-localization';

const NO_IMAGE = '/assets/photos/image-unavailable.svg';


interface OutletsBrowserProps {
  initialOutlets: Array<OutletData & { galleryImages?: string[]; isFeatured?: boolean; craftsOnSite?: string }>;
  initialTraders?: Array<{ id: string; slug: string; shopName: string; dzongkhag: string; town: string; shortDescription: string; craftKeys: string[]; productTypes: string[]; bannerUrl: string | null }>;
  tradersUnavailable?: boolean;
  clusters: any[];
  unavailable?: boolean;
  initialQuery?: string;
  searchResultsOnly?: boolean;
  directoryMode?: 'combined' | 'traders';
}

export default function OutletsBrowser({ initialOutlets, initialTraders = [], tradersUnavailable = false, clusters, unavailable = false, initialQuery = '', searchResultsOnly = false, directoryMode = 'combined' }: OutletsBrowserProps) {
  const { language, t } = useLanguage();
  const isDz = language === 'dz';
  const outletText = (outlet: OutletData, key: 'name' | 'place' | 'note' | 'description' | 'hours' | 'stalls' | 'payment') => resolveOutletText(outlet, language, key);

  const [showAllOutlets, setShowAllOutlets] = useState(false);
  const [filterType, setFilterType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [shuffleOffset, setShuffleOffset] = useState(0);

  // Featured outlet
  const featured = initialOutlets.find((o) => o.is_featured || o.isFeatured) || initialOutlets[0];
  const remainingOutlets = initialOutlets.filter((o) => o.key !== featured?.key);
  const rotationSize = remainingOutlets.length;

  useEffect(() => {
    if (searchResultsOnly || rotationSize <= 1) return;
    const timer = window.setInterval(() => {
      setShuffleOffset((offset) => (offset + 1) % rotationSize);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [rotationSize, searchResultsOnly]);

  const primaryOutlets = useMemo(() => {
    if (rotationSize <= 1) return remainingOutlets;
    const offset = shuffleOffset % rotationSize;
    return [...remainingOutlets.slice(offset), ...remainingOutlets.slice(0, offset)];
  }, [remainingOutlets, rotationSize, shuffleOffset]);

  // Filtered outlets based on type and search query
  const filteredOutlets = useMemo(() => {
    const searchableOutlets = searchResultsOnly ? initialOutlets : primaryOutlets;
    return searchableOutlets.filter((o) => {
      if (filterType !== 'ALL' && o.type !== filterType) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = `${o.name || ''} ${o.name_dz || ''}`.toLowerCase().includes(q);
        const matchesPlace = `${o.place || ''} ${o.place_dz || ''}`.toLowerCase().includes(q);
        const matchesCrafts = `${o.crafts_on_site || o.craftsOnSite || ''} ${o.crafts_on_site_dz || ''}`.toLowerCase().includes(q);
        const matchesDetails = `${o.note || ''} ${o.description || ''} ${o.type || ''}`.toLowerCase().includes(q);
        if (!matchesName && !matchesPlace && !matchesCrafts && !matchesDetails) return false;
      }
      return true;
    });
  }, [initialOutlets, primaryOutlets, filterType, searchQuery, searchResultsOnly]);

  // How many outlets to show initially before clicking "View More"
  const visibleOutlets = showAllOutlets ? filteredOutlets : filteredOutlets.slice(0, 3);

  if (searchResultsOnly) {
    const tradersOnly = directoryMode === 'traders';
    return (
      <main id="main">
        <section className="section" data-hab-section={tradersOnly ? 'trader-directory' : 'outlet-search'}>
          <p className="crumbs"><Link href="/">{t('nav.home', 'Home')}</Link> / {tradersOnly ? 'Trader directory' : isDz ? 'ཚོང་ཁང་' : 'Outlets'}</p>
          <div className="section__head">
            <div>
              <p className="eyebrow eyebrow--accent">{tradersOnly ? 'Find a shop' : 'HAB directory'}</p>
              <h1 className="display display--page">{tradersOnly ? 'Accredited traders' : isDz ? 'HAB གི་ཚོང་ཁང' : 'HAB outlets & traders'}</h1>
              {tradersOnly && <p className="section__lede">Search current HAB-accredited traders by shop, craft, product, or dzongkhag.</p>}
              {searchQuery.trim() && <p className="section__lede">{isDz ? 'འཚོལ་ཞིབ་གྲུབ་འབྲས' : 'Results matching'} “{searchQuery.trim()}”</p>}
            </div>
          </div>
          {tradersOnly && <form action="/traders" method="get" className="filterbar" role="search" style={{ marginBottom: 20 }}>
            <label className="visually-hidden" htmlFor="traderDirectorySearch">Search traders</label>
            <input className="input" id="traderDirectorySearch" name="q" type="search" defaultValue={initialQuery} placeholder="Search shop, trader, craft, product, or dzongkhag" />
            <button className="btn btn--accent" type="submit">Search</button>
          </form>}
          {(tradersOnly ? tradersUnavailable : unavailable && !initialTraders.length) ? <p role="alert">The trader directory is temporarily unavailable. Please try again shortly.</p> : filteredOutlets.length || initialTraders.length ? (
            <>
              {unavailable && <p role="alert" className="mb-4">The outlet directory is temporarily unavailable. Showing accredited trader matches only.</p>}
              <p className="footnote" style={{ marginBottom: 18 }}>{tradersOnly ? `${initialTraders.length} accredited ${initialTraders.length === 1 ? 'trader' : 'traders'} found` : `${filteredOutlets.length} ${isDz ? 'ཚོང་ཁང་ཐོ་བཀོད།' : filteredOutlets.length === 1 ? 'outlet' : 'outlets'} · ${initialTraders.length} ${initialTraders.length === 1 ? 'accredited trader' : 'accredited traders'} found`}</p>
              <div className="grid grid--3">
                {filteredOutlets.map((outlet: any) => (
                  <article key={outlet.key} data-hab-record-key={`outlet:${outlet.id || outlet.key}`} className="card outlet hover:shadow-md transition-shadow">
                    <Link href={`/outlets/${outlet.key}`}>
                      <div className="frame frame--wide16" style={{ position: 'relative', overflow: 'hidden' }}>
                        <Image src={outlet.imageUrl || NO_IMAGE} alt={outletText(outlet, 'name')} fill sizes="(max-width: 768px) 100vw, 33vw" style={{ objectFit: 'cover' }} loading="lazy" />
                      </div>
                    </Link>
                    <div className="card__body">
                      <span className="tag">{outlet.type}</span>
                      <h2 className="card__title clamp-2"><Link href={`/outlets/${outlet.key}`}>{outletText(outlet, 'name')}</Link></h2>
                      <p className="card__meta clamp-1 flex items-center gap-1"><MapPin className="w-3 h-3 text-[#8B2E24] flex-shrink-0" />{outletText(outlet, 'place')}</p>
                      <p className="card__text clamp-3">{outletText(outlet, 'note') || outletText(outlet, 'description')}</p>
                      {outlet.hours && <p className="outlet__hours flex items-center gap-1 text-xs text-[#6B5A4C] mt-2"><Clock className="w-3 h-3 text-slate-400" />{outletText(outlet, 'hours')}</p>}
                    </div>
                  </article>
                ))}
                {initialTraders.map((trader) => (
                  <article key={trader.id} data-hab-record-key={`trader:${trader.slug}`} className="card outlet hover:shadow-md transition-shadow">
                    <Link href={`/traders/${encodeURIComponent(trader.slug)}`}>
                      <div className="frame frame--wide16" style={{ position: 'relative', overflow: 'hidden' }}>
                        {trader.bannerUrl ? <Image src={trader.bannerUrl} alt={`${trader.shopName} shop`} fill unoptimized sizes="(max-width: 768px) 100vw, 33vw" style={{ objectFit: 'cover' }} loading="lazy" /> : <div className="absolute inset-0 flex items-center justify-center text-sm text-[#806d5b]">Shop photo not provided</div>}
                      </div>
                    </Link>
                    <div className="card__body">
                      <span className="tag">HAB Verified Trader</span>
                      <h2 className="card__title clamp-2"><Link href={`/traders/${encodeURIComponent(trader.slug)}`}>{trader.shopName}</Link></h2>
                      <p className="card__meta clamp-1 flex items-center gap-1"><MapPin className="w-3 h-3 text-[#8B2E24] flex-shrink-0" />{[trader.town, trader.dzongkhag].filter(Boolean).join(', ')}</p>
                      <p className="card__text clamp-3">{trader.shortDescription}</p>
                      {(trader.craftKeys.length > 0 || trader.productTypes.length > 0) && <p className="outlet__hours mt-2 text-xs text-[#6B5A4C]">{[trader.craftKeys.length ? `Crafts: ${trader.craftKeys.join(', ')}` : '', trader.productTypes.length ? `Products: ${trader.productTypes.join(', ')}` : ''].filter(Boolean).join(' · ')}</p>}
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : <div className="card" role="status" style={{ padding: 28 }}>{tradersOnly ? (searchQuery.trim() ? `No accredited traders match “${searchQuery.trim()}”.` : 'No public trader listings are available yet.') : tradersUnavailable ? 'Accredited trader listings are temporarily unavailable.' : searchQuery.trim() ? `No outlets or accredited traders match “${searchQuery.trim()}”.` : 'No outlets or accredited traders have been listed yet.'}</div>}
          {tradersUnavailable && (filteredOutlets.length > 0 || initialTraders.length > 0) && <p role="status" className="footnote" style={{ marginTop: 18 }}>Accredited trader listings are temporarily unavailable.</p>}
        </section>
      </main>
    );
  }

  return (
    <main id="main">
      {/* Featured Market Hero */}
      <section className="section relative" data-hab-section="outlets">
        <p className="crumbs">
          <Link href="/">{t('nav.home', 'Home')}</Link> / {isDz ? 'ཚོང་ཁང་དང་ལག་བཟོའི་གླིང་' : 'Outlets & clusters'}
        </p>

        {unavailable && <p role="alert">The outlet directory is temporarily unavailable. Please try again shortly.</p>}
        {!unavailable && !featured && <p>No outlets have been listed yet.</p>}
        {featured && (
          <>
            <div className="detailhero">
              <p className="eyebrow eyebrow--accent">
                {featured.type} · {isDz ? 'ལག་བཟོ་ཚོགས་པས་བདེན་དཔྱད་ཅན' : 'HAB validated'}
              </p>
              <h1 className="display display--page">{outletText(featured, 'name')}</h1>
              <p className="lede lede--wide">{outletText(featured, 'description') || outletText(featured, 'note')}</p>
              <div className="actions">
                <Link className="btn btn--accent" href={`/outlets/${featured.key}`}>
                  {isDz ? 'ཚོང་ཁང་འདིའི་སྐོར་ལྷག་པར་གཟིགས →' : 'Learn more about this market →'}
                </Link>
                <Link className="btn btn--outline" href="/contact?topic=visit">
                  {isDz ? 'ལྟ་བསྐོར་འཆར་གཞི་བཟོ' : 'Plan a group visit'}
                </Link>
              </div>
            </div>

              <div style={{ height: 440, marginTop: 24 }}><OutletGallery image={featured.imageUrl} galleryImages={featured.galleryImages} name={outletText(featured, 'name')} outletKey={featured.key} /></div>
          </>
        )}
      </section>

      {/* Featured Market Facts */}
      {featured && (
        <section className="section section--tight">
          <div className="craftfacts">
            <div className="craftfacts__cell">
              <span className="craftfacts__key">{isDz ? 'གནས་ས' : 'Where'}</span>
              <span className="craftfacts__val">{outletText(featured, 'place')}</span>
            </div>
            <div className="craftfacts__cell">
              <span className="craftfacts__key">{isDz ? 'སྒོ་ཕྱེའི་དུས་ཚོད' : 'Open'}</span>
              <span className="craftfacts__val">{outletText(featured, 'hours')}</span>
            </div>
            {featured.stalls && <div className="craftfacts__cell">
              <span className="craftfacts__key">{isDz ? 'ཚོང་ཁྲོམ་རྒྱ་ཁྱོན' : 'Scale'}</span>
              <span className="craftfacts__val">{outletText(featured, 'stalls')}</span>
            </div>}
            {featured.payment && <div className="craftfacts__cell">
              <span className="craftfacts__key">{isDz ? 'དངུལ་སྤྲོད' : 'Payment'}</span>
              <span className="craftfacts__val">{outletText(featured, 'payment')}</span>
            </div>}
          </div>
        </section>
      )}

      {/* Outlets List rotates by whole outlet record, preserving image and copy pairing. */}
      <section className="section">
        <div className="section__head flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="eyebrow eyebrow--accent flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              {isDz ? 'ཚོང་ཉོ་སའི་ས་གནས་གཞན' : 'Where else to buy'}
            </p>
            <h2 className="display display--sub">
              {isDz ? 'ལག་བཟོའི་ཚོང་ཁང་དང་ལས་ཁུངས' : 'Outlets & counters'}
            </h2>
            <p className="section__lede">
              {isDz
                ? 'འདི་ནང་ HAB གིས་ཐོ་བཀོད་ཡོད་པའི་ཚོང་ཁང་དང་ཚོང་ཁྲོམ་ཚུ་བཀོད་ཡོད།'
                : 'Explore the outlets and counters currently listed by HAB.'}
            </p>
          </div>
          <Link className="btn btn--ink btn--sm self-start md:self-auto" href="/shop">
            {isDz ? 'ཡང་ན་ གློག་རྡུལ་ཚོང་ཁང་ནང་གཟིགས →' : 'Or shop online →'}
          </Link>
        </div>

        {/* Filter & Search Bar */}
        <div className="my-6 p-4 bg-[#F8F5EE] border border-[#E4DDD1] rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-[#6B5A4C] flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              {isDz ? 'དབྱེ་ཁག:' : 'Type:'}
            </span>
            {['ALL', 'OUTLET', 'MARKET', 'COUNTER'].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setFilterType(type)}
                className={`px-3 py-1 text-xs rounded-full border transition-all ${
                  filterType === type
                    ? 'bg-[#8B2E24] text-white border-[#8B2E24] font-semibold shadow-xs'
                    : 'bg-white text-[#523D35] border-[#D8CEBF] hover:bg-[#EFE9DD]'
                }`}
              >
                {type === 'ALL'
                  ? isDz ? 'ཆ་མཉམ' : 'All Types'
                  : type === 'OUTLET'
                  ? isDz ? 'ཚོང་ཁང' : 'Retail Outlets'
                  : type === 'MARKET'
                  ? isDz ? 'ཁྲོམ་ར' : 'Craft Markets'
                  : isDz ? 'གནམ་ཐང་ལས་ཁུངས' : 'Airport Counters'}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder={isDz ? 'རྫོང་ཁག་ ཡང་ན་ ཚོང་ཁང་འཚོལ...' : 'Search outlet or Dzongkhag...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#D8CEBF] rounded-lg outline-none focus:border-[#8B2E24]"
            />
          </div>
        </div>

        {/* Outlets Grid */}
        <div className="grid grid--3">
          {visibleOutlets.map((o: any) => (
            <article key={o.key} data-hab-record-key={`outlet:${o.id || o.key}`} className="card outlet hover:shadow-md transition-shadow">
              <Link href={`/outlets/${o.key}`}>
                <div className="frame frame--wide16" style={{ position: 'relative', overflow: 'hidden' }}>
                  <Image
                    src={o.imageUrl || NO_IMAGE}
                    alt={outletText(o, 'name')}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    style={{ objectFit: 'cover' }}
                    loading="lazy"
                  />
                </div>
              </Link>
              <div className="card__body">
                <span className="tag">{o.type}</span>
                <h3 className="card__title clamp-2">
                  <Link href={`/outlets/${o.key}`}>{outletText(o, 'name')}</Link>
                </h3>
                <p className="card__meta clamp-1 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#8B2E24] flex-shrink-0" />
                  {outletText(o, 'place')}
                </p>
                <p className="card__text clamp-3">{outletText(o, 'note') || outletText(o, 'description')}</p>
                {o.hours && (
                  <p className="outlet__hours flex items-center gap-1 text-xs text-[#6B5A4C] mt-2">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {outletText(o, 'hours')}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>

        {!unavailable && filteredOutlets.length === 0 && <p>No outlets match the current search or filter.</p>}

        {/* Show the remaining outlets on request. */}
        {filteredOutlets.length > 3 && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setShowAllOutlets(!showAllOutlets)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#8B2E24] hover:bg-[#73241C] text-white font-semibold text-sm rounded-xl shadow-sm transition-all"
            >
              {showAllOutlets ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  {isDz ? 'ཚོང་ཁང་ཉུང་སུ་སྟོན' : 'Show Fewer Outlets'}
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  {isDz
                    ? `ཚོང་ཁང་མངམ་གཟིགས (${filteredOutlets.length})`
                    : `View More Outlets (${filteredOutlets.length} listed)`}
                </>
              )}
            </button>
          </div>
        )}

        {!unavailable && <p className="footnote" style={{ marginTop: 24, textAlign: 'center' }}>
          {initialOutlets.length} {isDz ? 'ཐོ་བཀོད་ཡོད་པའི་ཚོང་ཁང་།' : 'outlets currently listed by HAB.'}
        </p>}
      </section>

      {/* Clusters Section */}
      <section className="section">
        <div className="section__head">
          <div>
            <p className="eyebrow eyebrow--accent">{isDz ? 'ལག་བཟོའི་གླིང་ཚུ' : 'Artisan clusters'}</p>
            <h2 className="display display--sub">{isDz ? 'ལག་བཟོ་ཐོན་སའི་ས་གནས' : 'Where the crafts are made'}</h2>
            <p className="section__lede">
              {isDz
                ? 'ལག་བཟོའི་གླིང་ཟེར་མི་འདི་ གཡུས་ཁ་དང་ལུང་གཤོང་ནང་ ལག་ཤེས་དབྱེ་བ་གཅིག་ལུ་ དམིགས་བསལ་འཐུས་མི་ཚུ་ མཉམ་རུབ་ཐོག་ལས་བཟོ་སའི་ས་གནས་ཨིན།'
                : 'A cluster is a village or valley where one craft is concentrated, and where members hold a common price, buy materials together and receive visitors.'}
            </p>
          </div>
          <Link className="btn btn--ink btn--sm" href="/clusters">
            {isDz ? 'ལག་བཟོའི་གླིང་ཆ་མཉམ →' : 'All clusters →'}
          </Link>
        </div>

        <div className="grid grid--3">
          {clusters.slice(0, 3).map((c: any) => (
            <article key={c.key} data-hab-record-key={`cluster:${c.id || c.key}`} className="card cluster">
              <Link href={`/clusters/${c.key}`}>
                <div className="frame frame--wide16" style={{ position: 'relative', overflow: 'hidden' }}>
                  <Image
                    src={c.imageUrl || NO_IMAGE}
                    alt={c.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    style={{ objectFit: 'cover' }}
                  />
                </div>
              </Link>
              <div className="card__body">
                <p className="eyebrow eyebrow--accent eyebrow--sm">{c.craft_key || c.craftKey}</p>
                <h3 className="card__title clamp-2">
                  <Link href={`/clusters/${c.key}`}>{c.name}</Link>
                </h3>
                <p className="card__meta clamp-1">
                  {c.dzongkhag} · {c.members} {isDz ? 'འཐུས་མི' : 'members'} · {isDz ? 'གཞི་བཙུགས' : 'est.'} {c.established}
                </p>
                <p className="card__text clamp-3">{c.summary}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
