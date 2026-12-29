/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // نام و نسخهٔ فریم‌ورک در پاسخ‌ها افشا نشود (لایهٔ nginx هم هدر را پنهان می‌کند).
  poweredByHeader: false,
  // نقشهٔ منبع (source map) در بیلد پروداکشن ساخته/سرو نشود تا ساختار کد
  // سایت از راه فایل‌های ‎.js.map‎ لو نرود (لایهٔ nginx هم این پسوند را می‌بندد).
  productionBrowserSourceMaps: false,
  // انتشار بدون اخلال: بیلد در پوشهٔ جداگانه (مثلاً .next-build) ساخته می‌شود تا
  // نسخهٔ در حال اجرا دست‌نخورده سرو شود؛ بعد فقط یک جابه‌جایی چندثانیه‌ای انجام
  // می‌شود. در حالت عادی خالی است و خروجی همان .next همیشگی است.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  experimental: {
    proxyClientMaxBodySize: '36mb',
  },
  // پیش‌نمایشِ نسخهٔ آزمایشی زیر یک مسیر روی همان دامنه سرو می‌شود، چون فایروال ارائه‌دهنده
  // فقط ۸۰/۴۴۳ را باز گذاشته و پورت جداگانه از بیرون در دسترس نیست. در بیلد پروداکشن این
  // متغیر تنظیم نمی‌شود و پیکربندی دقیقاً مثل قبل می‌ماند.
  ...(process.env.NEXT_BASE_PATH ? { basePath: process.env.NEXT_BASE_PATH } : {}),
  // pdfkit فایل‌های داخلی (فونت‌های AFM/داده‌ها) را در زمان اجرا از node_modules می‌خواند؛
  // باید از باندل‌شدن توسط سرور خارج بماند.
  serverExternalPackages: ['pdfkit', 'fontkit'],
  images: {
    unoptimized: false,
    remotePatterns: [],
    formats: ['image/avif', 'image/webp'],
  },
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/about.html', destination: '/about', permanent: true },
      { source: '/courses.html', destination: '/courses', permanent: true },
      { source: '/actors.html', destination: '/actors', permanent: true },
      { source: '/gallery.html', destination: '/gallery', permanent: true },
      { source: '/blog.html', destination: '/blog', permanent: true },
      { source: '/news.html', destination: '/news', permanent: true },
      { source: '/podcast.html', destination: '/social-responsibility', permanent: true },
      { source: '/podcast', destination: '/social-responsibility', permanent: true },
      { source: '/works/cinema', destination: '/works/resume', permanent: true },
      { source: '/faq.html', destination: '/faq', permanent: true },
      { source: '/dashboard.html', destination: '/dashboard', permanent: true },
      { source: '/auth.html', destination: '/auth', permanent: true },
      { source: '/register.html', destination: '/register', permanent: true },
      { source: '/audition.html', destination: '/audition', permanent: true },
      { source: '/certificate.html', destination: '/certificate', permanent: true },
      { source: '/verify.html', destination: '/verify', permanent: true },
      { source: '/online-learning.html', destination: '/online-learning', permanent: true },
      { source: '/insurance.html', destination: '/insurance', permanent: true },
      { source: '/profile.html', destination: '/profile', permanent: true },
      { source: '/works-output.html', destination: '/works/output', permanent: true },
      { source: '/works-cinema.html', destination: '/works/resume', permanent: true },
      { source: '/works-advertising.html', destination: '/works/advertising', permanent: true },
      { source: '/works-resume.html', destination: '/works/resume', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      {
        // صفحه‌های ثبت‌نام و ورود نباید در مرورگر یا پروکسی‌های میانی کش شوند؛ در غیر
        // این صورت بازدیدکننده می‌تواند مدت‌ها بعد از انتشار اصلاح، هنوز نسخهٔ قدیمی را ببیند.
        source: '/audition',
        headers: [
          { key: 'Cache-Control', value: 'no-store, must-revalidate' },
        ],
      },
      {
        source: '/auth',
        headers: [
          { key: 'Cache-Control', value: 'no-store, must-revalidate' },
        ],
      },
      {
        source: '/panel',
        headers: [
          { key: 'Cache-Control', value: 'no-store, must-revalidate' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // قاب‌شدن فقط با frame-ancestors کنترل می‌شود؛ X-Frame-Options در حالت
          // سراسری ست نمی‌شود تا صفحهٔ فرم بتواند قواعد خودش را داشته باشد و
          // مرورگرهای قدیمی‌تر WebView هم دچار تناقض دو هدر نشوند.
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
      {
        // صفحهٔ فرم عمومی فقط یک فرم عمومی است و باید در مرورگر داخلی اینستاگرام و
        // فیس‌بوک باز شود؛ پس قاب‌شدن از سوی همان دو دامنه مجاز است.
        source: '/f/:slug*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self' https://*.instagram.com https://*.facebook.com https://*.facebook.net",
          },
        ],
      },
      {
        // صفحهٔ آزمون دسترسی هم برای عیب‌یابی باید در همان مرورگرها باز شود.
        source: '/check.html',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self' https://*.instagram.com https://*.facebook.com https://*.facebook.net",
          },
        ],
      },
      {
        // بخش‌های حساس هرگز نباید در هیچ قابی باز شوند.
        source: '/(dashboard|panel|auth|api)/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
