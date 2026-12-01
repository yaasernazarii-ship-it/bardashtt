import re, pathlib, sys

root = pathlib.Path('/project/cafe-app')
changed = []

def edit(path, pairs, count_required=True):
    p = root / path
    s = p.read_text(encoding='utf-8')
    o = s
    for a, b in pairs:
        s = s.replace(a, b)
    if s != o:
        p.write_text(s, encoding='utf-8')
        changed.append(path)
    return s

# 1) API prefixes in client code
api_re = re.compile(r"""(['"`])/api/""")
for p in (root / 'src').rglob('*'):
    if p.suffix in ('.ts', '.tsx'):
        s = p.read_text(encoding='utf-8')
        n = api_re.sub(lambda m: m.group(1) + '/cafe/api/', s)
        if n != s:
            p.write_text(n, encoding='utf-8')
            changed.append(str(p.relative_to(root)))

# 2) metadata / seo
edit('src/app/layout.tsx', [
    ("new URL('https://cafebardashtt.ir')", "new URL('https://www.bardashtt.com/cafe')"),
])
edit('src/app/sitemap.ts', [("const baseUrl = 'https://cafebardashtt.ir'", "const baseUrl = 'https://www.bardashtt.com/cafe'")])
edit('src/app/robots.ts', [("https://cafebardashtt.ir/sitemap.xml", "https://www.bardashtt.com/cafe/sitemap.xml")])
edit('src/app/manifest.ts', [
    ("src: '/images/bardasht-logo.jpeg'", "src: '/cafe/images/bardasht-logo.jpeg'"),
    ("start_url: '/'", "start_url: '/cafe'"),
])

# 3) raw anchors + css + images that Next does not prefix
edit('src/components/CafeMenu.tsx', [('href="/culture"', 'href="/cafe/culture"')])
edit('src/app/globals.css', [("url('/fonts/amiri-bold.ttf')", "url('/cafe/fonts/amiri-bold.ttf')")])
edit('src/components/EntryOffer.tsx', [('src="/images/acting-offer.jpeg"', 'src="/cafe/images/acting-offer.jpeg"')])

# 4) uploads live under the café prefix
edit('src/app/api/admin/upload/route.ts', [("uploads.push(`/uploads/${filename}`)", "uploads.push(`/cafe/uploads/${filename}`)")])
edit('src/lib/validation.ts', [("startsWith('/uploads/')", "startsWith('/cafe/uploads/')")])

# 5) service worker: scope to /cafe and never cache API or admin
(root / 'public/sw.js').write_text('''const cacheName = 'cafe-bardasht-v1'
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
''', encoding='utf-8')
changed.append('public/sw.js')

edit('src/components/PwaInstaller.tsx', [
    ("navigator.serviceWorker.register('/sw.js')", "navigator.serviceWorker.register('/cafe/sw.js', { scope: '/cafe/' })"),
])

print('\n'.join(sorted(set(changed))))
