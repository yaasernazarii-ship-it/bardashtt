import PageLayout from '@/components/PageLayout';
import Icon from '@/components/Icon';
import { loadContent, splitLines } from '@/lib/siteContent';
import { siteUrl } from '@/lib/siteUrl';
import './cafe.css';

// بخش «کافه کتاب برداشت» داخل همین سایت — نه لینک به دامنهٔ جداگانه.
// همهٔ متن‌ها و تصاویرش از گروه «کافه کتاب برداشت» در پنل مدیریت و محتوا می‌آید.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const site = await siteUrl();
  const t = await loadContent();
  const title = t('cafe.hero.title');
  const em = t('cafe.hero.titleEm');
  return {
    title: 'کافه کتاب برداشت',
    description: t('cafe.footer.text') || 'کافه‌کتاب برداشت در ساری؛ قهوه، کتاب و گفتگو.',
    alternates: { canonical: `${site}/cafe` },
    openGraph: {
      title: `${title} ${em}`.trim(),
      description: t('cafe.hero.text'),
      url: `${site}/cafe`,
      images: t('cafe.hero.image') ? [{ url: t('cafe.hero.image') }] : undefined,
    },
  };
}

// هر خط منو: «نام | توضیح | قیمت | دسته»
function parseItems(value) {
  return splitLines(value)
    .map((line) => {
      const [name, desc, price, category] = line.split('|').map((part) => (part || '').trim());
      return name ? { name, desc, price, category } : null;
    })
    .filter(Boolean);
}

export default async function CafePage() {
  const t = await loadContent();
  const site = await siteUrl();
  const items = parseItems(t('cafe.menu.items'));
  const mapUrl = t('cafe.visit.mapUrl');

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    name: 'کافه کتاب برداشت',
    url: `${site}/cafe`,
    image: t('cafe.hero.image') ? `${site}${t('cafe.hero.image')}` : undefined,
    description: t('cafe.footer.text'),
    address: {
      '@type': 'PostalAddress',
      streetAddress: t('cafe.visit.address'),
      addressLocality: 'ساری',
      addressCountry: 'IR',
    },
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '09:00',
      closes: '23:00',
    },
  };

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />

      <div className="cf">
        {/* هدر */}
        <section className="cf-hero">
          <div className="cf-wrap cf-hero__grid">
            <div className="cf-hero__copy">
              {t('cafe.hero.eyebrow') ? <p className="cf-eyebrow">{t('cafe.hero.eyebrow')}</p> : null}
              <h1 className="cf-hero__title">
                {t('cafe.hero.title')}
                {t('cafe.hero.titleEm') ? <em>{t('cafe.hero.titleEm')}</em> : null}
              </h1>
              {t('cafe.hero.text') ? <p className="cf-hero__text">{t('cafe.hero.text')}</p> : null}
              <div className="cf-hero__acts">
                <a href="#menu" className="cf-btn cf-btn--solid">دیدن منو</a>
                {mapUrl ? (
                  <a href={mapUrl} className="cf-btn" target="_blank" rel="noopener noreferrer">
                    {t('cafe.visit.mapLabel')}
                    <Icon name="mapPin" size={16} />
                  </a>
                ) : null}
              </div>
              <div className="cf-hours">
                <Icon name="clock" size={16} />
                <span>{t('cafe.visit.hours')}</span>
              </div>
            </div>
            {t('cafe.hero.image') ? (
              <figure className="cf-hero__photo">
                <img src={t('cafe.hero.image')} alt={t('cafe.hero.imageAlt')} width="1400" height="875" fetchPriority="high" />
                <figcaption><span>ساری</span><span>برداشت</span></figcaption>
              </figure>
            ) : null}
          </div>
        </section>

        {/* منو */}
        {items.length > 0 && (
          <section id="menu" className="cf-sec cf-sec--cream">
            <div className="cf-wrap">
              <div className="cf-head">
                {t('cafe.menu.kicker') ? <p className="cf-eyebrow">{t('cafe.menu.kicker')}</p> : null}
                <h2 className="cf-h2">{t('cafe.menu.title')}</h2>
                {t('cafe.menu.note') ? <p className="cf-head__note">{t('cafe.menu.note')}</p> : null}
              </div>
              <ul className="cf-menu">
                {items.map((item, i) => (
                  <li key={`${item.name}-${i}`} className="cf-menu__item">
                    <div className="cf-menu__top">
                      <h3>{item.name}</h3>
                      <span className="cf-menu__dots" aria-hidden="true" />
                      {item.price ? <b className="cf-menu__price">{item.price} <small>تومان</small></b> : null}
                    </div>
                    <div className="cf-menu__bottom">
                      {item.desc ? <p>{item.desc}</p> : null}
                      {item.category ? <span className="cf-menu__cat">{item.category}</span> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* درباره */}
        <section className="cf-sec">
          <div className="cf-wrap cf-about">
            <div className="cf-about__copy">
              {t('cafe.about.kicker') ? <p className="cf-eyebrow">{t('cafe.about.kicker')}</p> : null}
              <h2 className="cf-h2 cf-h2--serif">{t('cafe.about.title')}</h2>
              {t('cafe.about.p1') ? <p className="cf-lead">{t('cafe.about.p1')}</p> : null}
              {t('cafe.about.p2') ? <p className="cf-text">{t('cafe.about.p2')}</p> : null}
            </div>
            {t('cafe.about.image') ? (
              <figure className="cf-about__photo">
                <img src={t('cafe.about.image')} alt={t('cafe.about.imageAlt')} width="900" height="1350" loading="lazy" decoding="async" />
              </figure>
            ) : null}
          </div>
        </section>

        {/* مراجعه */}
        <section className="cf-visit">
          <div className="cf-wrap cf-visit__grid">
            <div>
              {t('cafe.visit.kicker') ? <p className="cf-eyebrow cf-eyebrow--light">{t('cafe.visit.kicker')}</p> : null}
              <h2 className="cf-h2 cf-visit__title">{t('cafe.visit.title')}</h2>
            </div>
            <div className="cf-visit__info">
              <div className="cf-visit__row">
                <Icon name="mapPin" size={18} />
                <span>{t('cafe.visit.address')}</span>
              </div>
              <div className="cf-visit__row">
                <Icon name="clock" size={18} />
                <span>{t('cafe.visit.hours')}</span>
              </div>
              {mapUrl ? (
                <a href={mapUrl} className="cf-btn cf-btn--gold" target="_blank" rel="noopener noreferrer">
                  {t('cafe.visit.mapLabel')}
                  <Icon name="mapPin" size={16} />
                </a>
              ) : null}
            </div>
          </div>
        </section>
      </div>
    </PageLayout>
  );
}
