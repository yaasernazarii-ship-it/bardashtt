import { siteUrl } from './siteUrl';

export { siteUrl };

export const DEFAULT_SEO_DESCRIPTION = 'آموزشگاه بازیگری برداشت - خانه هنر، سینما و تولید فیلم در تهران و ساری.';
export const DEFAULT_IMAGE_ALT = 'تصویر مرتبط با خدمات آموزشی و هنری خانه برداشت';

const TITLE_SUFFIX = ' | برداشت';
const MAX_PAGE_TITLE_LENGTH = 60;

export function seoTitle(value, fallback = 'مطلب') {
  const title = String(value || fallback).trim() || fallback;
  const maxTitleLength = MAX_PAGE_TITLE_LENGTH - TITLE_SUFFIX.length;
  const compactTitle = title.length > maxTitleLength ? `${title.slice(0, maxTitleLength - 1).trimEnd()}…` : title;
  return { absolute: `${compactTitle}${TITLE_SUFFIX}` };
}

export function seoDescription(post) {
  const description = String(post.metaDescription || post.excerpt || post.body || '').replace(/^#{1,3}\s*/gm, '').trim();
  return description ? description.slice(0, 160) : DEFAULT_SEO_DESCRIPTION;
}

export function seoImageAlt(value) {
  return String(value || '').trim() || DEFAULT_IMAGE_ALT;
}

// schema.org Article — برای صفحهٔ جزئیات مطلب (وبلاگ/اخبار).
// image باید از قبل توسط فراخواننده (با siteUrl() همان درخواست) مطلق ساخته شده باشد.
// site: آدرس پایهٔ همان درخواست (siteUrl()) — فقط برای ساختِ لوگوی سازمان در publisher.
export function articleJsonLd({ title, description, url, image, datePublished, dateModified, site, type = 'Article', isBasedOn }) {
  return {
    '@context': 'https://schema.org',
    '@type': type,
    headline: title,
    description: description || undefined,
    image: [image],
    datePublished: datePublished ? new Date(datePublished).toISOString() : undefined,
    dateModified: dateModified ? new Date(dateModified).toISOString() : (datePublished ? new Date(datePublished).toISOString() : undefined),
    author: { '@type': 'Organization', name: 'خانواده برداشت' },
    publisher: {
      '@type': 'Organization',
      name: 'خانواده برداشت',
      logo: { '@type': 'ImageObject', url: `${site}/imgg.png` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    isBasedOn: isBasedOn || undefined,
    url,
  };
}

// schema.org BreadcrumbList — items: [{ name, url? }] (آخرین آیتم بدون url یعنی صفحهٔ جاری)
export function breadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      ...(it.url ? { item: it.url } : {}),
    })),
  };
}

// schema.org FAQPage — groups: [{ items: [{ q, a }] }]
export function faqJsonLd(groups) {
  const questions = groups.flatMap((g) => g.items);
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map((it) => ({
      '@type': 'Question',
      name: it.q,
      acceptedAnswer: { '@type': 'Answer', text: it.a },
    })),
  };
}

// schema.org ItemList از Courseها — برای صفحهٔ چارت دوره‌ها.
// courses: [{ name, description, items[] }] — همهٔ دوره‌ها، نه فقط دورهٔ فعال.
// site: آدرس پایهٔ همان درخواست (siteUrl()).
export function courseListJsonLd(courses, { site, url }) {
  const provider = {
    '@type': 'Organization',
    name: 'خانواده برداشت',
    url: site,
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: courses.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Course',
        name: c.name,
        description: c.description || undefined,
        url: `${url}#course-panel-${i}`,
        inLanguage: 'fa-IR',
        provider,
        teaches: c.items?.length ? c.items : undefined,
        // دوره‌های حضوری و بدون شهریه‌اند؛ Offer با قیمت صفر شرطِ Rich Result گوگل را کامل می‌کند.
        offers: {
          '@type': 'Offer',
          price: 0,
          priceCurrency: 'IRR',
          category: 'Free',
          availability: 'https://schema.org/InStock',
          url: `${site}/audition`,
        },
        hasCourseInstance: {
          '@type': 'CourseInstance',
          courseMode: 'Onsite',
          courseWorkload: 'PT4H',
          location: { '@type': 'Place', name: 'آموزشگاه خانواده برداشت', address: 'تهران، ایران' },
        },
      },
    })),
  };
}

// صفحهٔ یک دورهٔ آنلاین (فروشی): نبودِ این داده یعنی گوگل و دستیارهای هوش مصنوعی
// صفحه را «یک صفحهٔ معمولی» می‌بینند، نه یک دورهٔ قابل‌خرید با قیمت و ارائه‌دهنده.
export function courseJsonLd({ title, description, url, image, price, site, lessons }) {
  const priceToman = Number(price) || 0;
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: title,
    description: description || undefined,
    url,
    image: image ? [image] : undefined,
    inLanguage: 'fa-IR',
    provider: { '@id': `${site}/#organization` },
    ...(lessons ? { numberOfCredits: lessons } : {}),
    offers: {
      '@type': 'Offer',
      // قیمت در سایت به تومان است و schema.org واحد رسمی ایران را ریال می‌داند.
      price: priceToman * 10,
      priceCurrency: 'IRR',
      availability: 'https://schema.org/InStock',
      url,
      category: priceToman > 0 ? 'PaedCourses' : 'Free',
    },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'Online',
      location: { '@type': 'VirtualLocation', url },
    },
  };
}

export function jsonLdScript(data) {
  // escape '<' تا اگر متنِ عنوان/توضیحات حاوی «</script>» بود، از تگ اسکریپت خارج نشود.
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c') };
}
