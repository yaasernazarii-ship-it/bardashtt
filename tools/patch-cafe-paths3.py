import pathlib
root = pathlib.Path('/project/cafe-app')
changed = []

def edit(rel, pairs):
    p = root / rel
    s = p.read_text(encoding='utf-8')
    o = s
    for a, b in pairs:
        assert a in s, f'{rel}: missing {a[:70]}'
        s = s.replace(a, b)
    if s != o:
        p.write_text(s, encoding='utf-8'); changed.append(rel)

# --- public layout (footer links + logo)
edit('src/app/(public)/layout.tsx', [
    ("import { EntryOffer } from '@/components/EntryOffer'",
     "import { EntryOffer } from '@/components/EntryOffer'\nimport { withCafeBase } from '@/lib/cafe-path'"),
    ('<Link href="/" className="cinematic-brand">', '<Link href="/cafe" className="cinematic-brand">'),
    ('<Image src="/images/bardasht-logo.jpeg"', '<Image src={withCafeBase("/images/bardasht-logo.jpeg")}'),
    ('<Link href="/menu">منوی کافه</Link>', '<Link href="/cafe/menu">منوی کافه</Link>'),
    ('<Link href="/about">دنیای برداشت</Link>', '<Link href="/cafe/about">دنیای برداشت</Link>'),
    ('<Link href="/contact">تماس و مسیریابی</Link>', '<Link href="/cafe/contact">تماس و مسیریابی</Link>'),
])

# --- home page
edit('src/app/(public)/page.tsx', [
    ("import { getContent } from '@/lib/store'",
     "import { getContent } from '@/lib/store'\nimport { withCafeBase } from '@/lib/cafe-path'"),
    ("{ path: '/menu'", "{ path: '/cafe/menu'"),
    ("{ path: '/about'", "{ path: '/cafe/about'"),
    ('<Image src={home?.image || \'/images/bardasht-space.webp\'}',
     '<Image src={withCafeBase(home?.image || \'/images/bardasht-space.webp\')}'),
    ('<Link href="/menu" className="atelier-button">', '<Link href="/cafe/menu" className="atelier-button">'),
    ('<Link href="/about" className="atelier-text-link">', '<Link href="/cafe/about" className="atelier-text-link">'),
    ('<Image src="/images/bardasht-space.webp"', '<Image src={withCafeBase("/images/bardasht-space.webp")}'),
    ('<Image src="/images/bardasht-logo.jpeg"', '<Image src={withCafeBase("/images/bardasht-logo.jpeg")}'),
    ('<Link href="/menu" className="atelier-button light">', '<Link href="/cafe/menu" className="atelier-button light">'),
])

# --- admin layout + admin reflections link
edit('src/app/admin/layout.tsx', [
    ('<Link href="/" className="admin-brand">', '<Link href="/cafe" className="admin-brand">'),
    ('<Link href="/menu">مشاهدهٔ منو</Link>', '<Link href="/cafe/menu">مشاهدهٔ منو</Link>'),
])
s = (root / 'src/app/admin/layout.tsx').read_text(encoding='utf-8')
s = s.replace('href="/admin/', 'href="/cafe/admin/')
(root / 'src/app/admin/layout.tsx').write_text(s, encoding='utf-8')
changed.append('src/app/admin/layout.tsx (admin links)')

edit('src/app/admin/reflections/page.tsx', [
    ('href="/culture"', 'href="/cafe/culture"'),
    ('href="/admin/login"', 'href="/cafe/admin/login"'),
])
print('\n'.join(changed))
