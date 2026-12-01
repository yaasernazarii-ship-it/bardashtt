import pathlib
root = pathlib.Path('/project/cafe-app')
changed = []

def edit(rel, pairs):
    p = root / rel
    s = p.read_text(encoding='utf-8'); o = s
    for a, b in pairs:
        assert a in s, f'{rel}: missing {a[:70]}'
        s = s.replace(a, b)
    if s != o:
        p.write_text(s, encoding='utf-8'); changed.append(rel)

edit('src/app/(public)/page.tsx', [
    ("import { getContent } from '@/lib/store'",
     "import { getContent } from '@/lib/store'\nimport { withCafeBase } from '@/lib/cafe-path'"),
    ("href: '/menu'", "href: '/cafe/menu'"),
    ("href: '/about'", "href: '/cafe/about'"),
    ("<Image src={home?.image || '/images/bardasht-space.webp'}",
     "<Image src={withCafeBase(home?.image || '/images/bardasht-space.webp')}"),
    ('<Link href="/menu" className="atelier-button">', '<Link href="/cafe/menu" className="atelier-button">'),
    ('<Link href="/about" className="atelier-text-link">', '<Link href="/cafe/about" className="atelier-text-link">'),
    ('<Image src="/images/bardasht-space.webp"', '<Image src={withCafeBase("/images/bardasht-space.webp")}'),
    ('<Image src="/images/bardasht-logo.jpeg"', '<Image src={withCafeBase("/images/bardasht-logo.jpeg")}'),
    ('<Link href="/menu" className="atelier-button light">', '<Link href="/cafe/menu" className="atelier-button light">'),
])

edit('src/app/admin/layout.tsx', [
    ('<Link href="/" className="admin-brand">', '<Link href="/cafe" className="admin-brand">'),
    ('<Link href="/menu">مشاهدهٔ منو</Link>', '<Link href="/cafe/menu">مشاهدهٔ منو</Link>'),
])
p = root / 'src/app/admin/layout.tsx'
p.write_text(p.read_text(encoding='utf-8').replace('href="/admin/', 'href="/cafe/admin/'), encoding='utf-8')
changed.append('src/app/admin/layout.tsx')

edit('src/app/admin/reflections/page.tsx', [
    ('href="/culture"', 'href="/cafe/culture"'),
    ('href="/admin/login"', 'href="/cafe/admin/login"'),
])
print('\n'.join(changed))
