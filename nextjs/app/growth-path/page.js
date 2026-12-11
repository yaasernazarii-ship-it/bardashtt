import Link from 'next/link';
import PageLayout from '@/components/PageLayout';
import Icon from '@/components/Icon';
import { loadContent, splitLines } from '@/lib/siteContent';
import { pageMetadata } from '@/lib/pageMeta';
import { siteUrl } from '@/lib/siteUrl';

// متن این صفحه در پنل («متن‌های سایت» ← «صفحهٔ مسیر رشد هنرجو») قابل ویرایش است.
// قالب هر فهرست: هر خط یک مورد با شکل «عنوان | توضیح».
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

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: t('growthPath.title'),
    description: t('growthPath.intro'),
    url: `${site}/growth-path`,
    inLanguage: 'fa-IR',
    isPartOf: { '@type': 'WebSite', name: 'خانواده برداشت', url: site },
  };

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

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
