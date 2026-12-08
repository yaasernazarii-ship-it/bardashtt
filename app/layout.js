import { Vazirmatn } from 'next/font/google';
import './globals.css';
import BookPromo from '@/components/BookPromo';
import PwaRegistration from '@/components/PwaRegistration';
import AssetGuard from '@/components/AssetGuard';
import { siteUrl } from '@/lib/siteUrl';

const vazirmatn = Vazirmatn({
  subsets: ['arabic'],
  weight: ['300', '400', '500', '600', '700', '800', '900'],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1b1b1b',
  colorScheme: 'light',
  viewportFit: 'cover',
};

// metadataBase باید بر اساس دامنهٔ همان درخواست باشد (siteUrl())، نه یک مقدار ثابت؛
// در غیر این صورت همهٔ URLهای نسبیِ سئو (canonical/OG) روی هر دو دامنه به یک دامنهٔ ثابت حل می‌شدند.
export async function generateMetadata() {
  const base = await siteUrl();
  const verificationTitle = base === 'https://bardashtt.ir.bardashtt.com';
  return {
    metadataBase: new URL(base),
    applicationName: 'خانواده برداشت',
    manifest: '/manifest.webmanifest',
    appleWebApp: {
      capable: true,
      title: 'خانواده برداشت',
      statusBarStyle: 'black-translucent',
    },
    formatDetection: { telephone: false },
    title: {
      default: verificationTitle ? '55990608' : 'خانواده برداشت | آموزش رایگان بازیگری سینما',
      template: '%s | برداشت',
    },
    description: 'آموزشگاه بازیگری برداشت - خانه هنر، سینما و تولید فیلم در تهران و ساری.',
    keywords: ['آموزشگاه بازیگری رایگان', 'دوره بازیگری سینما', 'کلاس بازیگری ایران', 'خانواده برداشت', 'یاسر نظری', 'آموزش بازیگری تهران'],
    alternates: { canonical: '/' },
    openGraph: {
      type: 'website',
      locale: 'fa_IR',
      siteName: 'خانواده برداشت',
      url: '/',
      title: 'خانواده برداشت | آموزش رایگان بازیگری سینما',
      description: 'آموزش رایگان و حرفه‌ای بازیگری سینما برای کشف و پرورش استعدادهای هنری.',
    },
    twitter: { card: 'summary_large_image' },
    robots: { index: true, follow: true },
  };
}

export default async function RootLayout({ children }) {
  const base = await siteUrl();
  return (
    <html lang="fa" dir="rtl" translate="no" className={vazirmatn.className}>
      <head>
        <meta name="google" content="notranslate" />
        <script
          type="text/javascript"
          dangerouslySetInnerHTML={{
            // آمارگیری فقط بعد از کامل‌شدن بارگذاری و با تأخیر اجرا می‌شود. دامنهٔ
            // clarity.ms در ایران کند یا مسدود است و در مرورگرهای داخلی پیام‌رسان‌ها
            // درخواست معلق به آن می‌تواند صفحه را نیمه‌کاره نشان دهد؛ پس هیچ‌وقت در
            // مسیر نمایش صفحه قرار نمی‌گیرد. روی صفحهٔ فرم عمومی هم اجرا نمی‌شود.
            __html: `(function(){function go(){if(location.pathname.startsWith('/f/'))return;var u=navigator.userAgent;if(/Instagram|FBAN|FBAV|\\\\bwv\\\\)/.test(u))return;var c=window,l=document,a='clarity',r='script',i='yvrnu6oby8';c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};var t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;var y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);}if(document.readyState==='complete'){setTimeout(go,1200);}else{window.addEventListener('load',function(){setTimeout(go,1200);});}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'EducationalOrganization',
                  '@id': `${base}/#organization`,
                  name: 'خانه برداشت',
                  legalName: 'آموزشگاه آزاد سینمایی تک برداشت',
                  alternateName: 'خانواده برداشت',
                  description: 'آموزشگاه بازیگری سینما و فیلم‌سازی با فعالیت آموزشی در تهران و مازندران.',
                  url: base,
                  mainEntityOfPage: `${base}/khane-bardasht`,
                  logo: `${base}/bardasht-logo.png`,
                  telephone: '+982191090934',
                  // نشانی مرکز اصلی در سطح خودِ سازمان؛ گوگل و دستیارهای هوش مصنوعی
                  // برای «کسب‌وکار محلی» این را جدا از شعبه‌ها می‌خوانند.
                  address: { '@type': 'PostalAddress', addressLocality: 'تهران', streetAddress: 'میدان فاطمی', addressCountry: 'IR' },
                  sameAs: [
                    'https://instagram.com/bardashtt',
                    'https://ble.ir/bardasht_family',
                    'https://eitaa.com/bardashtcinema',
                  ],
                  contactPoint: { '@type': 'ContactPoint', telephone: '+982191090934', contactType: 'customer service', availableLanguage: 'fa' },
                  location: [
                    { '@type': 'Place', '@id': `${base}/#tehran-campus`, name: 'شعبهٔ تهران خانه برداشت', address: { '@type': 'PostalAddress', addressLocality: 'تهران', streetAddress: 'میدان فاطمی', addressCountry: 'IR' } },
                    { '@type': 'Place', '@id': `${base}/#sari-campus`, name: 'شعبهٔ مازندران خانه برداشت', address: { '@type': 'PostalAddress', addressLocality: 'ساری', streetAddress: 'بلوار طالقانی، روبه‌روی شهابی، طالقانی ۱۰، خانهٔ برداشت', addressCountry: 'IR' } },
                  ],
                  foundingLocation: [{ '@id': `${base}/#tehran-campus` }, { '@id': `${base}/#sari-campus` }],
                  founder: { '@id': `${base}/yaser-nazari#person` },
                  areaServed: 'IR',
                  knowsAbout: [
                    'آموزش بازیگری سینما',
                    'دوره‌های بازیگری',
                    'فیلم‌سازی',
                  ],
                },
                {
                  '@type': 'WebSite',
                  '@id': `${base}/#website`,
                  url: base,
                  name: 'خانواده برداشت',
                  inLanguage: 'fa-IR',
                  publisher: { '@id': `${base}/#organization` },
                },
              ],
            }),
          }}
        />
      </head>
      <body>
        <PwaRegistration />
        <AssetGuard />
        {children}
        <BookPromo />
      </body>
    </html>
  );
}
