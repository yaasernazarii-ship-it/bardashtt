import Link from 'next/link';
import PageLayout from '@/components/PageLayout';
import Icon from '@/components/Icon';
import { loadContent, splitLines } from '@/lib/siteContent';
import { pageMetadata } from '@/lib/pageMeta';
import { siteUrl } from '@/lib/siteUrl';
import { faqJsonLd, jsonLdScript } from '@/lib/seo';

// متن این صفحه در پنل («متن‌های سایت» ← «صفحهٔ مسیر رشد هنرجو») قابل ویرایش است.
// قالب هر فهرست: هر خط یک مورد با شکل «عنوان | توضیح» یا «سؤال | پاسخ».
export async function generateMetadata() {
  return pageMetadata('growthPath');
}

export const dynamic = 'force-dynamic';

function pairs(raw) {
  return splitLines(raw).map((line) => {
    const i = line.indexOf('|');
    return i < 0 ? [line.trim(), ''] : [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  }).filter(([title]) => title);
}

const toFa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

export default async function GrowthPathPage() {
  const t = await loadContent();
  const site = await siteUrl();
  const statuses = pairs(t('growthPath.statuses'));
  const dossier = pairs(t('growthPath.dossier'));
  const facts = pairs(t('growthPath.facts'));
  const faq = pairs(t('growthPath.faq'));

  const pageUrl = `${site}/growth-path`;
  const imageSrc = String(t('growthPath.image') || '').trim();
  const imageUrl = imageSrc ? (imageSrc.startsWith('http') ? imageSrc : `${site}${imageSrc}`) : '';
  const imageAlt = t('growthPath.imageAlt') || t('growthPath.title');
  const imageCaption = t('growthPath.imageCaption') || '';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: t('growthPath.title'),
    description: t('growthPath.intro'),
    url: pageUrl,
    inLanguage: 'fa-IR',
    isPartOf: { '@type': 'WebSite', name: 'خانواده برداشت', url: site },
    // تصویر اصلی صفحه، برای سئوی تصویر و نسبت‌دادن درست عکس به همین صفحه.
    ...(imageUrl ? {
      primaryImageOfPage: { '@id': `${pageUrl}#dashboard-image` },
      image: [imageUrl],
    } : {}),
    about: {
      '@type': 'Thing',
      name: 'مسیر رشد هنرجو در آموزش بازیگری',
      description: 'سیستم پیگیری هدف، عادت، تمرین، ارزیابی مهارت و بازخورد مربی برای هنرجویان بازیگری.',
    },
  };

  const imageLd = imageUrl ? {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    '@id': `${pageUrl}#dashboard-image`,
    contentUrl: imageUrl,
    url: imageUrl,
    name: 'داشبورد مسیر رشد هنرجو — خانواده برداشت',
    description: imageAlt,
    ...(imageCaption ? { caption: imageCaption } : {}),
    inLanguage: 'fa-IR',
    representativeOfPage: true,
    width: 1024,
    height: 1024,
    creditText: 'خانواده برداشت',
    creator: { '@type': 'Organization', name: 'خانواده برداشت', url: site },
    publisher: { '@type': 'Organization', name: 'خانواده برداشت', url: site },
    isPartOf: { '@id': pageUrl },
  } : null;

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(jsonLd)} />
      {imageLd ? <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(imageLd)} /> : null}
      {faq.length ? <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(faqJsonLd([{ items: faq.map(([q, a]) => ({ q, a })) }]))} /> : null}

      <div className="page-header">
        <div className="page-header__inner">
          <div className="page-header__tag">{t('growthPath.tag')}</div>
          <h1>{t('growthPath.title')}</h1>
          <p>{t('growthPath.subtitle')}</p>
          <div className="breadcrumb"><Link href="/">خانه</Link> › {t('growthPath.title')}</div>
        </div>
      </div>

      <section className="gp-section" style={{ background: 'var(--bg)' }}>
        <div className="container">
          <div className="gp-lead">
            <span className="gp-eyebrow">{t('growthPath.leadEyebrow')}</span>
            <h2 className="gp-title">{t('growthPath.leadTitle')}</h2>
            <p className="gp-text">{t('growthPath.intro')}</p>
          </div>

          <div className="gp-cards">
            {statuses.map(([title, text], i) => (
              <article className="gp-card" key={title}>
                <span className="gp-card__ico"><Icon name={['users', 'checkMark', 'alertTriangle', 'clock'][i] || 'sparkles'} size={22} /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {imageSrc ? (
        <section className="gp-section gp-section--white" aria-labelledby="gp-figure-title">
          <div className="container">
            <h2 id="gp-figure-title" className="gp-figure-title">{t('growthPath.imageTitle')}</h2>
            <figure className="gp-figure">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc}
                alt={imageAlt}
                width="1024"
                height="1024"
                loading="lazy"
                decoding="async"
                className="gp-figure__img"
              />
              {imageCaption ? <figcaption className="gp-figure__cap">{imageCaption}</figcaption> : null}
            </figure>
          </div>
        </section>
      ) : null}

      <section className="gp-section gp-section--white">
        <div className="container">
          <div className="gp-lead">
            <span className="gp-eyebrow">{t('growthPath.dossierEyebrow')}</span>
            <h2 className="gp-title">{t('growthPath.dossierTitle')}</h2>
            <p className="gp-text">{t('growthPath.dossierIntro')}</p>
          </div>

          <div className="gp-grid">
            {dossier.map(([title, text], i) => (
              <div className="gp-step" key={title}>
                <div className="gp-step__num">{toFa(i + 1)}</div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="gp-section" style={{ background: 'var(--bg)' }}>
        <div className="container">
          <div className="gp-split">
            <div>
              <span className="gp-eyebrow">{t('growthPath.studentEyebrow')}</span>
              <h2 className="gp-title">{t('growthPath.studentTitle')}</h2>
              <p className="gp-text">{t('growthPath.studentText')}</p>
            </div>
            <div className="gp-quote">
              <p>{t('growthPath.studentQuote')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* خلاصهٔ کوتاه و فهرست‌وار: هم برای خوانندهٔ شتاب‌زده، هم برای موتورهای هوش
          مصنوعی که پاسخ را از همین بندها نقل می‌کنند. */}
      {facts.length ? (
        <section className="gp-section gp-section--white">
          <div className="container">
            <div className="gp-lead">
              <span className="gp-eyebrow">{t('growthPath.factsEyebrow')}</span>
              <h2 className="gp-title">{t('growthPath.factsTitle')}</h2>
            </div>
            <ul className="gp-facts">
              {facts.map(([title, text]) => (
                <li key={title}><strong>{title}</strong>{text ? <span>{text}</span> : null}</li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {faq.length ? (
        <section className="gp-section" style={{ background: 'var(--bg)' }}>
          <div className="container">
            <div className="gp-lead">
              <span className="gp-eyebrow">{t('growthPath.faqEyebrow')}</span>
              <h2 className="gp-title">{t('growthPath.faqTitle')}</h2>
            </div>
            <div className="gp-faq">
              {faq.map(([q, a]) => (
                <details className="gp-faq__item" key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="gp-section gp-section--dark">
        <div className="container gp-closing">
          <h2 className="gp-title">{t('growthPath.closingTitle')}</h2>
          <p className="gp-text">{t('growthPath.closingText')}</p>
          <div className="gp-actions">
            <Link href="/courses" className="btn btn--gold">{t('growthPath.cta')}</Link>
            <Link href="/audition" className="btn btn--outline gp-actions__ghost">{t('growthPath.ctaSecondary')}</Link>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
