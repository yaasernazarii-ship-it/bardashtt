const cacheName = 'cafe-bardasht-v2'
const assets = ['/cafe/images/bardasht-logo.jpeg']
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)).then(() => self.skipWaiting())))
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim())))
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/cafe/')) return
  // دادهٔ پویا (منو، خاطرات، پنل) هرگز کش نمی‌شود تا موجودی و پنل کهنه نشوند.
  if (url.pathname.startsWith('/cafe/api/') || url.pathname.startsWith('/cafe/admin')) {
    if (event.request.mode === 'navigate') event.respondWith(fetch(event.request).catch(() => caches.match('/cafe/')))
    return
  }
  if (event.request.mode === 'navigate') { event.respondWith(fetch(event.request).catch(() => caches.match('/cafe/'))); return }
  if (url.pathname.startsWith('/cafe/_next/static/')) {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)))
    return
  }
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)))
})
