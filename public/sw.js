const CACHE = 'bardasht-pwa-v8';
const OFFLINE_URL = '/offline.html';
const STATIC_ASSETS = [
  OFFLINE_URL,
  '/pwa-192.png',
  '/pwa-512.png',
  '/pwa-maskable-192.png',
  '/pwa-maskable-512.png',
];

// صفحهٔ جانشین وقتی نه شبکه پاسخ می‌دهد و نه نسخهٔ آفلاین در کش هست.
// بدون این، respondWith(undefined) مرورگر را با خطای بارگذاری سایت روبه‌رو می‌کند.
function fallbackPage() {
  return new Response(
    '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>اتصال برقرار نشد</title>'
    + '<body style="font-family:Tahoma,sans-serif;background:#121212;color:#f5f0e6;display:flex;'
    + 'align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;padding:24px">'
    + '<div><h1 style="color:#f0c82f;font-size:1.3rem">اتصال برقرار نشد</h1>'
    + '<p>اینترنت را بررسی کنید و دوباره تلاش کنید.</p>'
    + '<p><a href="" style="color:#f0c82f">تلاش دوباره</a></p></div></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

// ناوبری هرگز نباید به خطای مرورگر برسد: اول شبکه، بعد صفحهٔ آفلاین کش‌شده، در نهایت صفحهٔ جانشین.
async function navigateFallback(request) {
  try {
    return await fetch(request, { cache: 'no-store' });
  } catch {
    const cached = await caches.match(OFFLINE_URL).catch(() => undefined);
    return cached || fallbackPage();
  }
}

self.addEventListener('install', (event) => {
  // هر فایل جدا ذخیره می‌شود؛ شکست یک فایل نباید کل نصب و کش را از کار بیندازد.
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.all(
      STATIC_ASSETS.map((asset) => cache.add(asset).catch(() => undefined)),
    )),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => Promise.all(clients.map((client) => {
        client.postMessage({ type: 'PWA_REFRESH' });
        // نسخه‌های قبلی listener پیام نداشتند؛ navigate باعث می‌شود PWA قدیمی iOS
        // نیز HTML و جاوااسکریپت هماهنگِ بیلد جاری را دریافت کند.
        return client.navigate(client.url).catch(() => undefined);
      }))),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // صفحهٔ فرم عمومی با لینک مستقیم به اشتراک گذاشته می‌شود و باید در هر شرایطی
  // با مرورگر خود کاربر باز شود؛ سرویس‌ورکر هیچ لایه‌ای روی آن نمی‌گذارد.
  if (url.pathname.startsWith('/f/')) return;

  // پاسخ‌های شخصی، API و احراز هویت هرگز کش نمی‌شوند تا اطلاعات کاربران با هم مخلوط نشود.
  if (
    url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/dashboard')
    || url.pathname.startsWith('/auth')
    || url.pathname.startsWith('/panel')
  ) {
    if (request.mode === 'navigate') event.respondWith(navigateFallback(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigateFallback(request));
    return;
  }

  // فایل‌های بیلد Next نام نسخه‌دار و تغییرناپذیر دارند. اگر فایل قبلاً دریافت شده
  // باشد، خواندن آن از کش از ناقص ماندن hydration در شروع PWA جلوگیری می‌کند.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })).catch(() => fetch(request)),
    );
    return;
  }

  if (/\.(?:png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })).catch(() => fetch(request)),
    );
  }
});
