import pathlib, re
root = pathlib.Path('/project/cafe-app')
changed = []

def edit(rel, pairs):
    p = root / rel
    s = p.read_text(encoding='utf-8')
    o = s
    for a, b in pairs:
        assert a in s, f'{rel}: missing {a[:60]}'
        s = s.replace(a, b)
    if s != o:
        p.write_text(s, encoding='utf-8')
        changed.append(rel)

# --- CategoryTiles: تصاویر دسته‌بندی (علت اصلی «عکس‌ها بارگذاری نشده»)
edit('src/components/CategoryTiles.tsx', [
    ("import { ProductIcon } from '@/components/ProductIcon'",
     "import { ProductIcon } from '@/components/ProductIcon'\nimport { withCafeBase } from '@/lib/cafe-path'"),
    ("<img src={`/images/categories/${categoryImages[item]}.webp`}",
     "<img src={withCafeBase(`/images/categories/${categoryImages[item]}.webp`)}"),
])

# --- PublicHeader
edit('src/components/PublicHeader.tsx', [
    ("import { ArrowDownLeft } from 'lucide-react'",
     "import { ArrowDownLeft } from 'lucide-react'\nimport { withCafeBase } from '@/lib/cafe-path'"),
    ('href="/"', 'href="/cafe"'),
    ('src="/images/bardasht-logo.jpeg"', 'src={withCafeBase("/images/bardasht-logo.jpeg")}'),
])

# --- AboutWorld
edit('src/components/AboutWorld.tsx', [
    ('href="/culture#memory-wall"', 'href="/cafe/culture#memory-wall"'),
    ('href="/culture"', 'href="/cafe/culture"'),
])
