import PageLayout from '@/components/PageLayout';
import Icon from '@/components/Icon';
import CinemaParsForm from '@/components/CinemaParsForm';
import { loadContent, splitLines } from '@/lib/siteContent';
import { siteUrl } from '@/lib/siteUrl';
import './cinema-pars.css';

export const dynamic = 'force-dynamic';

// هفت خدمت صفحه، در دو دسته. هر خدمت عنوان، یک جملهٔ خلاصه و چند بند دارد.
// متن‌ها از رجیستری محتوا می‌آیند تا از پنل قابل ویرایش باشند.
const SERVICE_GROUPS = [
  { group: 1, items: [
    { n: 1, icon: 'clapperboard' },
    { n: 2, icon: 'megaphone' },
    { n: 3, icon: 'mic' },
  ] },
  { group: 2, items: [
    { n: 4, icon: 'shield' },
    { n: 5, icon: 'fileText' },
    { n: 6, icon: 'chart' },
    { n: 7, icon: 'users' },
  ] },
];

const NAV = [
  { id: 'about', label: 'دربارهٔ مجموعه' },
  { id: 'services', label: 'حوزه‌های فعالیت' },
  { id: 'work', label: 'پشتوانه و نمونه کار' },
  { id: 'projects', label: 'پروژه‌ها' },
  { id: 'management', label: 'مدیریت' },
  { id: 'legal', label: 'اطلاعات حقوقی' },
  { id: 'contact', label: 'تماس' },
];

export async function generateMetadata() {
  const site = await siteUrl();
  const t = await loadContent();
  const url = `${site}/cinema-pars`;
  // قالب سایت خودش «| برداشت» را اضافه می‌کند؛ با absolute از تکرار نام برند
  // در عنوان جلوگیری می‌شود. عنوان زیر ۶۰ کاراکتر می‌ماند و کلیدواژهٔ اصلی
  // («تولید فیلم») و خدمت‌های تازه را در بر می‌گیرد.
  const title = `${t('cp.hero.title')} | تولید فیلم، تیزر و مشاورهٔ رسانه`;
  const description = `${t('cp.hero.text')} — ${t('cp.projects.title')}.`;
  const image = t('cp.hero.image') || '/cinema-pars/cp-hero.webp';
  return {
    // absolute چون قالب «| برداشت» سایت نام برند را دو بار تکرار می‌کرد.
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'fa_IR',
      url,
      siteName: t('cp.hero.title'),
      title,
      description,
      images: [{ url: image, alt: t('cp.hero.title') }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function CinemaParsPage() {
  const t = await loadContent();
  const site = await siteUrl();
  const phone = t('contact.phone');
  const brandName = t('cp.hero.title');
  const logo = t('cp.logo');

  const serviceGroups = SERVICE_GROUPS.map((g) => ({
    group: g.group,
    title: t(`cp.services.group${g.group}`),
    items: g.items.map((s) => ({
      ...s,
      title: t(`cp.service${s.n}.title`),
      body: t(`cp.service${s.n}.body`),
      items: splitLines(t(`cp.service${s.n}.items`)),
      image: t(`cp.service${s.n}.image`),
      imageAlt: t(`cp.service${s.n}.imageAlt`),
    })).filter((s) => s.title),
  })).filter((g) => g.items.length > 0);

  // سه کارت: پشتوانه به «دربارهٔ ما»، و دو صفحهٔ نمونه کار (فیلم‌ها و تبلیغات).
  const works = [
    { key: 'resume', icon: 'graduationCap' },
    { key: 'portfolio', icon: 'clapperboard' },
    { key: 'ads', icon: 'megaphone' },
  ].map((w) => ({
    ...w,
    title: t(`cp.work.${w.key}Title`),
    text: t(`cp.work.${w.key}Text`),
    cta: t(`cp.work.${w.key}Cta`),
    url: t(`cp.work.${w.key}Url`),
  })).filter((w) => w.title && w.url);

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${site}/cinema-pars#organization`,
        name: brandName,
        alternateName: 'Cinema Pars',
        description: t('cp.hero.text'),
        url: `${site}/cinema-pars`,
        ...(logo ? { logo: `${site}${logo}` } : {}),
        telephone: phone ? `+98${phone.replace(/^0/, '')}` : undefined,
        address: { '@type': 'PostalAddress', addressLocality: 'تهران', streetAddress: t('contact.tehranAddress'), addressCountry: 'IR' },
        sameAs: [t('contact.instagramUrl')].filter(Boolean),
        identifier: { '@type': 'PropertyValue', name: 'شماره ثبت', value: t('cp.legal.nationalId') },
        founder: { '@type': 'Person', name: t('cp.management.name'), jobTitle: t('cp.management.role') },
        knowsAbout: [
          'تولید فیلم و سریال', 'تیزر تبلیغاتی', 'موزیک‌ویدیو', 'فیلم مستند صنعتی',
          'مشاورهٔ حقوقی سینما', 'ارزیابی فیلم‌نامه', 'بودجه‌بندی پروژهٔ سینمایی', 'روابط عمومی و برندینگ',
        ],
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: t('cp.services.heading'),
          itemListElement: serviceGroups.flatMap((g) => g.items.map((s) => ({
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: s.title,
              description: s.body || undefined,
              serviceType: s.title,
              areaServed: { '@type': 'Country', name: 'ایران' },
              provider: { '@id': `${site}/cinema-pars#organization` },
              // تصویر ایندکس‌پذیر با نام، توضیح و مجوز استفاده: هم گوگل تصویر
              // و هم موتورهای هوش مصنوعی می‌توانند منبع را دقیق نسبت دهند.
              ...(s.image ? {
                image: {
                  '@type': 'ImageObject',
                  contentUrl: `${site}${s.image}`,
                  name: `تصویر خدمت ${s.title}`,
                  description: s.imageAlt || s.title,
                  caption: s.imageAlt || s.title,
                  width: 800,
                  height: 450,
                  encodingFormat: 'image/webp',
                  creditText: brandName,
                  creator: { '@id': `${site}/cinema-pars#organization` },
                  copyrightNotice: `${brandName}`,
                  license: `${site}/cinema-pars`,
                },
              } : {}),
            },
          }))),
        },
      },
      {
        '@type': 'Movie',
        name: t('cp.projects.title'),
        url: `${site}/cinema-pars#projects`,
        image: t('cp.projects.image') ? `${site}${t('cp.projects.image')}` : undefined,
        director: { '@type': 'Person', name: t('cp.management.name') },
        productionCompany: { '@id': `${site}/cinema-pars#organization` },
        inLanguage: 'fa-IR',
        description: `${t('cp.projects.title')}، ${t('cp.projects.registerLabel')} ${t('cp.projects.registerValue')}، ${t('cp.projects.statusValue')}.`,
      },
      {
        '@type': 'WebPage',
        '@id': `${site}/cinema-pars`,
        url: `${site}/cinema-pars`,
        name: brandName,
        inLanguage: 'fa-IR',
        isPartOf: { '@id': `${site}/#organization` },
      },
    ],
  };

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />

      <div className="cp">
        {/* هدر اختصاصی صفحه */}
        <header className="cp-bar">
          <div className="cp-bar__inner">
            <a href="#top" className="cp-brand">
              {logo ? <img src={logo} alt={brandName} width={48} height={48} /> : null}
              <span>
                <b>{brandName}</b>
                {t('cp.brand.sub') ? <small>{t('cp.brand.sub')}</small> : null}
              </span>
            </a>
            <nav className="cp-nav" aria-label="بخش‌های صفحه">
              {NAV.map((n) => <a key={n.id} href={`#${n.id}`}>{n.label}</a>)}
            </nav>

            {/* منوی موبایل: زیر ۱۰۲۴px منوی افقی جا نمی‌شود، پس یک کشوی جمع‌وجور
                می‌ماند تا کاربر موبایل هم به همهٔ بخش‌ها و فرم برسد. بدون جاوااسکریپت
                هم با <details> باز و بسته می‌شود. */}
            <details className="cp-menu">
              <summary className="cp-menu__btn" aria-label="منوی بخش‌های صفحه">
                <Icon name="menu" size={20} />
                <span>بخش‌ها</span>
              </summary>
              <nav className="cp-menu__list" aria-label="بخش‌های صفحه">
                {NAV.map((n) => <a key={n.id} href={`#${n.id}`}>{n.label}</a>)}
              </nav>
            </details>
          </div>
        </header>

        {/* Hero */}
        <section id="top" className="cp-hero">
          {t('cp.hero.image') ? (
            <img className="cp-hero__img" src={t('cp.hero.image')} alt="" width="1376" height="768" fetchPriority="high" />
          ) : null}
          <div className="cp-hero__veil" aria-hidden="true" />
          <div className="cp-wrap cp-hero__inner">
            {t('cp.hero.eyebrow') ? <p className="cp-kicker">{t('cp.hero.eyebrow')}</p> : null}
            <h1 className="cp-hero__title">{brandName}</h1>
            {/* نام برند به‌تنهایی کلیدواژهٔ اصلی («تولید فیلم») را به گوگل نمی‌گفت؛
                این تیتر کوتاه آن را اضافه می‌کند. شعارِ پنل هم اگر پر باشد در ادامه می‌آید. */}
            <p className="cp-hero__slogan">
              تولید فیلم، مشاوره و خدمات رسانه‌ای
              {t('cp.hero.slogan') ? <span className="cp-hero__motto">«{t('cp.hero.slogan')}»</span> : null}
            </p>
            {t('cp.hero.text') ? <p className="cp-hero__text">{t('cp.hero.text')}</p> : null}
            <div className="cp-hero__actions">
              <a href="#about" className="cp-btn cp-btn--solid">{t('cp.hero.ctaPrimary')}</a>
              <a href="#collaborate" className="cp-btn cp-btn--ghost">{t('cp.hero.ctaSecondary')}</a>
            </div>
          </div>
        </section>

        {/* دربارهٔ مجموعه */}
        <section id="about" className="cp-sec">
          <div className={`cp-wrap${t('cp.about.image') ? ' cp-split' : ''}`}>
            <div>
              {t('cp.about.kicker') ? <p className="cp-kicker">{t('cp.about.kicker')}</p> : null}
              <h2 className="cp-h2">{t('cp.about.heading')}</h2>
              {t('cp.about.p1') ? <p className="cp-lead">{t('cp.about.p1')}</p> : null}
              {t('cp.about.p2') ? <p className="cp-text">{t('cp.about.p2')}</p> : null}
            </div>
            {t('cp.about.image') ? (
              <figure className="cp-figure">
                <img src={t('cp.about.image')} alt={t('cp.about.imageAlt')} width="1376" height="768" loading="lazy" decoding="async" />
                {t('cp.about.imageCaption') ? <figcaption>{t('cp.about.imageCaption')}</figcaption> : null}
              </figure>
            ) : null}
          </div>
        </section>

        {/* حوزه‌های فعالیت — دو دسته، هر خدمت با بندهایش */}
        {serviceGroups.length > 0 && (
          <section id="services" className="cp-sec cp-sec--alt">
            <div className="cp-wrap">
              <div className="cp-head">
                {t('cp.services.kicker') ? <p className="cp-kicker">{t('cp.services.kicker')}</p> : null}
                <h2 className="cp-h2">{t('cp.services.heading')}</h2>
                {t('cp.services.text') ? <p className="cp-lead cp-services__lead">{t('cp.services.text')}</p> : null}
              </div>
              {serviceGroups.map((g) => (
                <div key={g.group} className="cp-sgroup">
                  {g.title ? <h3 className="cp-sgroup__title">{g.title}</h3> : null}
                  <div className="cp-cards">
                    {g.items.map((s) => (
                      <article key={s.n} className="cp-card">
                        {/* تصویر کارت: هویت بصری مجموعه + تصویر ایندکس‌پذیر.
                            alt توصیفی از پنل می‌آید تا برای گوگل و صفحه‌خوان معنا داشته باشد. */}
                        {s.image ? (
                          <figure className="cp-card__media">
                            <img
                              src={s.image}
                              alt={s.imageAlt || s.title}
                              width="800"
                              height="450"
                              loading="lazy"
                              decoding="async"
                            />
                          </figure>
                        ) : null}
                        <div className="cp-card__body">
                          <span className="cp-card__ico" aria-hidden="true"><Icon name={s.icon} size={26} strokeWidth={1.4} /></span>
                          <h4>{s.title}</h4>
                          {s.body ? <p className="cp-card__lead">{s.body}</p> : null}
                          {s.items.length > 0 ? (
                            <ul className="cp-card__list">
                              {s.items.map((item, i) => <li key={i}>{item}</li>)}
                            </ul>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* پشتوانه و نمونه کار — دو لینک به صفحات موجود سایت */}
        {works.length > 0 && (
          <section id="work" className="cp-sec">
            <div className="cp-wrap">
              <div className="cp-head">
                {t('cp.work.kicker') ? <p className="cp-kicker">{t('cp.work.kicker')}</p> : null}
                <h2 className="cp-h2">{t('cp.work.heading')}</h2>
              </div>
              <div className="cp-works">
                {works.map((w) => (
                  <a key={w.key} className="cp-work" href={w.url}>
                    <span className="cp-work__ico" aria-hidden="true"><Icon name={w.icon} size={24} strokeWidth={1.4} /></span>
                    <h3>{w.title}</h3>
                    {w.text ? <p>{w.text}</p> : null}
                    {w.cta ? <span className="cp-work__cta">{w.cta} <Icon name="arrowLeft" size={16} /></span> : null}
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* پروژه‌ها */}
        <section id="projects" className="cp-sec">
          <div className="cp-wrap">
            <div className="cp-head">
              {t('cp.projects.kicker') ? <p className="cp-kicker">{t('cp.projects.kicker')}</p> : null}
              <h2 className="cp-h2">{t('cp.projects.heading')}</h2>
            </div>
            <article className="cp-project">
              {t('cp.projects.image') ? (
                <figure className="cp-project__media">
                  <img src={t('cp.projects.image')} alt={t('cp.projects.imageAlt')} width="1408" height="768" loading="lazy" decoding="async" />
                </figure>
              ) : null}
              <div className="cp-project__body">
                {t('cp.projects.tag') ? <span className="cp-tag">{t('cp.projects.tag')}</span> : null}
                <h3>{t('cp.projects.title')}</h3>
                <dl className="cp-facts">
                  {t('cp.projects.registerValue') ? (
                    <div><dt>{t('cp.projects.registerLabel')}</dt><dd><span dir="ltr">{t('cp.projects.registerValue')}</span></dd></div>
                  ) : null}
                  {t('cp.projects.statusValue') ? (
                    <div><dt>{t('cp.projects.statusLabel')}</dt><dd>{t('cp.projects.statusValue')}</dd></div>
                  ) : null}
                </dl>
              </div>
            </article>
          </div>
        </section>

        {/* مدیریت مجموعه — بدون هیچ تصویری از مدیر */}
        <section id="management" className="cp-sec cp-sec--alt">
          <div className="cp-wrap cp-management">
            {t('cp.management.kicker') ? <p className="cp-kicker">{t('cp.management.kicker')}</p> : null}
            <h2 className="cp-h2">{t('cp.management.heading')}</h2>
            <p className="cp-management__name">{t('cp.management.name')}</p>
            <p className="cp-management__role">{t('cp.management.role')}</p>
            {t('cp.management.text') ? <p className="cp-text cp-management__text">{t('cp.management.text')}</p> : null}
          </div>
        </section>

        {/* اطلاعات حقوقی */}
        <section id="legal" className="cp-sec">
          <div className="cp-wrap">
            <div className="cp-head">
              {t('cp.legal.kicker') ? <p className="cp-kicker">{t('cp.legal.kicker')}</p> : null}
              <h2 className="cp-h2">{t('cp.legal.heading')}</h2>
            </div>
            <dl className="cp-legal">
              {t('cp.legal.name') ? <div><dt>نام مجموعه</dt><dd>{t('cp.legal.name')}</dd></div> : null}
              {t('cp.legal.nationalId') ? <div><dt>شماره ثبت</dt><dd><span dir="ltr">{t('cp.legal.nationalId')}</span></dd></div> : null}
              {t('cp.legal.subject') ? <div><dt>موضوع فعالیت</dt><dd>{t('cp.legal.subject')}</dd></div> : null}
            </dl>
          </div>
        </section>

        {/* درخواست همکاری — یک بلوک کامل */}
        <section id="collaborate" className="cp-sec cp-sec--alt">
          <div className="cp-wrap cp-collab">
            <figure className="cp-collab__banner">
              <img src={t('cp.collaborate.image') || '/cinema-pars/cp-workshop.webp'} alt={t('cp.collaborate.imageAlt')} width="1200" height="675" loading="lazy" decoding="async" />
            </figure>

            <div className="cp-collab__head">
              {t('cp.collaborate.kicker') ? <p className="cp-kicker cp-kicker--c">{t('cp.collaborate.kicker')}</p> : null}
              <h2 className="cp-h2 cp-h2--c">{t('cp.collaborate.heading')}</h2>
              {t('cp.collaborate.text') ? <p className="cp-collab__lead">{t('cp.collaborate.text')}</p> : null}
            </div>

            <div className="cp-collab__panel">
              <CinemaParsForm
                labels={{
                  name: t('cp.form.name'),
                  phone: t('cp.form.phone'),
                  email: t('cp.form.email'),
                  emailOptional: t('cp.form.emailOptional'),
                  subject: t('cp.form.subject'),
                  message: t('cp.form.message'),
                  placeholder: t('cp.form.placeholder'),
                  subjects: splitLines(t('cp.form.subjects')),
                  submit: t('cp.form.submit'),
                  sending: t('cp.form.sending'),
                  note: t('cp.form.note'),
                  successTitle: t('cp.form.successTitle'),
                  successText: t('cp.form.successText'),
                  successAgain: t('cp.form.successAgain'),
                }}
              />
            </div>
          </div>
        </section>

        {/* تماس */}
        <section id="contact" className="cp-sec">
          <div className="cp-wrap">
            <div className="cp-head">
              {t('cp.contact.kicker') ? <p className="cp-kicker">{t('cp.contact.kicker')}</p> : null}
              <h2 className="cp-h2">{t('cp.contact.heading')}</h2>
            </div>
            <div className="cp-contact">
              <a className="cp-contact__item" href={`tel:${phone}`}>
                <span aria-hidden="true"><Icon name="phone" size={20} /></span>
                <small>{t('cp.contact.phoneLabel')}</small>
                <b dir="ltr">{t('nav.support.phoneText')}</b>
              </a>
              <div className="cp-contact__item">
                <span aria-hidden="true"><Icon name="mapPin" size={20} /></span>
                <small>{t('contact.tehranLabel')}</small>
                <b>{t('contact.tehranAddress')}</b>
              </div>
              <div className="cp-contact__item">
                <span aria-hidden="true"><Icon name="mapPin" size={20} /></span>
                <small>{t('contact.mazandaranLabel')}</small>
                <b>{t('contact.mazandaranAddress')}</b>
              </div>
              <a className="cp-contact__item" href={t('contact.instagramUrl')} target="_blank" rel="noopener noreferrer">
                <span aria-hidden="true"><Icon name="instagram" size={20} /></span>
                <small>{t('cp.contact.instagramLabel')}</small>
                <b dir="ltr">{t('contact.instagram')}</b>
              </a>
            </div>
          </div>
        </section>

        {/* نوار پایانی اختصاصی */}
        <footer className="cp-foot">
          <div className="cp-wrap cp-foot__inner">
            <div className="cp-foot__brand">
              {logo ? <img src={logo} alt={brandName} width={56} height={56} loading="lazy" /> : null}
              <div>
                <b>{brandName}</b>
                {t('cp.footer.text') ? <p>{t('cp.footer.text')}</p> : null}
              </div>
            </div>
            <nav className="cp-foot__links" aria-label="بخش‌های صفحه">
              {NAV.map((n) => <a key={n.id} href={`#${n.id}`}>{n.label}</a>)}
            </nav>
            <div className="cp-foot__contact">
              <a href={`tel:${phone}`} dir="ltr">{t('nav.support.phoneText')}</a>
              <span>{t('contact.tehranAddress')}</span>
              <span>{t('contact.instagram')}</span>
            </div>
          </div>
          <div className="cp-wrap cp-foot__copy">{t('cp.footer.copyright')}</div>
        </footer>
      </div>
    </PageLayout>
  );
}
