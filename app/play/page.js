import Link from 'next/link';
import PageLayout from '@/components/PageLayout';
import { defaultFor, loadContent, splitLines } from '@/lib/siteContent';
import { pageMetadata } from '@/lib/pageMeta';
import { siteUrl } from '@/lib/siteUrl';
import { faqJsonLd, jsonLdScript } from '@/lib/seo';
import { listPublishedGames, getPublishedGame } from '@/lib/play/game';
import './play.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const meta = await pageMetadata('play');
  const main = (await listPublishedGames())[0];
  if (!main) return meta;
  const t = await loadContent();
  // عنوان مرورگر هم مثل تیتر صفحه از رکورد بازی می‌آید، مگر اینکه مدیر در «متن صفحات»
  // عمداً عنوان سئوی همین صفحه را عوض کرده باشد.
  const custom = String(t('seo.play.title') || '').trim();
  if (custom && custom !== String(defaultFor('seo.play.title') || '').trim()) return meta;
  // قالب عنوانِ ریشه خودش «| برداشت» را اضافه می‌کند؛ اینجا فقط نام بازی.
  const title = main.title;
  return { ...meta, title, openGraph: { ...meta.openGraph, title } };
}

const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

function pairs(raw) {
  return splitLines(raw).map((line) => {
    const i = line.indexOf('|');
    return i < 0 ? [line.trim(), ''] : [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  }).filter(([title]) => title);
}

export default async function PlayLandingPage() {
  const t = await loadContent();
  const site = await siteUrl();
  const games = await listPublishedGames();
  const main = games[0] || null;

  // تیتر و زیرتیتر این صفحه از رکورد بازی خوانده می‌شوند تا هر ویرایشی در پنل «بازی‌ها»
  // بلافاصله همین‌جا دیده شود. متن «متن صفحات» فقط وقتی اولویت دارد که مدیر عمداً
  // چیزی در آن نوشته باشد (پیش‌فرضش خالی است).
  const heroTitle = String(t('play.hero.title') || '').trim() || main?.title || 'آیا تو استعداد بازیگری داری؟';
  const heroSub = String(t('play.hero.subtitle') || '').trim() || main?.tagline || 'سه صحنه. پانزده تصمیم. حدود ده دقیقه.';

  // صحنه‌های بازی اصلی، برای کارت‌های صفحهٔ ورود (فقط عنوان و مشخصات؛ هیچ محتوای بازی لو نمی‌رود).
  let scenes = [];
  if (main) {
    const data = await getPublishedGame(main.slug);
    scenes = (data?.content?.scenarios || []).map((s, i) => ({
      key: s.key,
      title: s.title,
      short: s.short || '',
      difficulty: s.difficulty || 'medium',
      minutes: s.minutes || 3,
      number: i + 1,
    }));
  }

  const limits = splitLines(t('play.limits.items'));
  const faq = pairs(t('play.faq'));
  const heroImage = String(t('play.hero.image') || '/play/hero.jpg').trim();
  const pageUrl = `${site}/play`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: heroTitle,
    description: t('play.intro.text'),
    url: pageUrl,
    inLanguage: 'fa-IR',
    isPartOf: { '@type': 'WebSite', name: 'خانواده برداشت', url: site },
    primaryImageOfPage: { '@id': `${pageUrl}#hero-image` },
    image: [`${site}${heroImage}`],
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: scenes.map((s, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Game',
          name: s.title,
          description: s.short,
          url: `${site}/play/${main?.slug || 'acting'}`,
          numberOfPlayers: { '@type': 'QuantitativeValue', value: 1 },
        },
      })),
    },
  };

  const imageLd = {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    '@id': `${pageUrl}#hero-image`,
    contentUrl: `${site}${heroImage}`,
    url: `${site}${heroImage}`,
    caption: heroTitle,
    representativeOfPage: true,
  };

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(imageLd) }} />
      {faq.length ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd([{ items: faq.map(([q, a]) => ({ q, a })) }])) }} />
      ) : null}

      <div className="pl-root" style={{ paddingBottom: 40 }}>
        <div className="pl-wrap">
          <section className="pl-hero">
            <div
              className="pl-hero__media"
              style={{ backgroundImage: `url(${heroImage})` }}
              role="img"
              aria-label={heroTitle}
            />
            <div className="pl-hero__body">
              <span className="pl-eyebrow">{t('play.hero.eyebrow')}</span>
              <h1 className="pl-title">{heroTitle}</h1>
              <p className="pl-sub">{heroSub}</p>
              <Link
                href={`/play/${main?.slug || 'acting'}/start`}
                className="pl-cta pl-cta--wide"
                style={{ textDecoration: 'none' }}
              >
                {t('play.hero.cta')}
              </Link>
              <p className="pl-under">{t('play.hero.note')}</p>
            </div>
          </section>

          <section className="pl-section">
            <h2 className="pl-h2">{t('play.intro.title')}</h2>
            <p style={{ fontSize: '0.94rem', lineHeight: 1.95, color: 'rgba(237,230,214,.72)', margin: 0 }}>
              {t('play.intro.text')}
            </p>
          </section>

          {scenes.length ? (
            <section className="pl-section">
              <h2 className="pl-h2">{t('play.scenes.title')}</h2>
              <div className="pl-scenes">
                {scenes.map((s) => (
                  <div className="pl-scene" key={s.key}>
                    <span className="pl-scene__num">{fa(s.number).padStart(2, '۰')}</span>
                    <div>
                      <h3 className="pl-scene__title">{s.title}</h3>
                      <p className="pl-scene__meta">
                        {s.short}
                        {s.short ? ' · ' : ''}
                        {s.difficulty === 'easy' ? 'آسان' : s.difficulty === 'hard' ? 'سخت' : 'متوسط'} · {fa(s.minutes)} دقیقه · ۵ لحظه
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="pl-section">
            <div className="pl-note">
              <p className="pl-note__title">{t('play.limits.title')}</p>
              <ul>
                {limits.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </section>

          {faq.length ? (
            <section className="pl-section">
              <h2 className="pl-h2">پرسش‌های متداول</h2>
              <div className="pl-faq">
                {faq.map(([q, a]) => (
                  <details key={q}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </PageLayout>
  );
}
