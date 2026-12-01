import pathlib
root = pathlib.Path('/project/cafe-app/src/app/(public)')
BASE = 'https://www.bardashtt.com/cafe'

changed = []

def patch(rel, old, new):
    p = root / rel
    s = p.read_text(encoding='utf-8')
    assert old in s, f'{rel}: missing pattern'
    p.write_text(s.replace(old, new, 1), encoding='utf-8')
    changed.append(rel)

patch('menu/page.tsx',
    "export const metadata: Metadata = { title: 'منوی دیجیتال', description: 'منوی دیجیتال کافه کتاب برداشت در ساری' }",
    "export const metadata: Metadata = { title: 'منوی دیجیتال', description: 'منوی دیجیتال کافه کتاب برداشت در ساری', alternates: { canonical: 'https://www.bardashtt.com/cafe/menu' } }")

patch('culture/page.tsx',
    "export const metadata: Metadata = { title: 'کتاب و فرهنگ', description: 'برداشت خوانندگان کافه کتاب برداشت؛ جمله‌های ماندگار و نگاه‌های تازه به کتاب‌ها.' }",
    "export const metadata: Metadata = { title: 'کتاب و فرهنگ', description: 'برداشت خوانندگان کافه کتاب برداشت؛ جمله‌های ماندگار و نگاه‌های تازه به کتاب‌ها.', alternates: { canonical: 'https://www.bardashtt.com/cafe/culture' } }")

patch('about/page.tsx',
    "export const metadata: Metadata = { title: 'دنیای برداشت', description: 'داستان کافه کتاب برداشت در ساری' }",
    "export const metadata: Metadata = { title: 'دنیای برداشت', description: 'داستان کافه کتاب برداشت در ساری', alternates: { canonical: 'https://www.bardashtt.com/cafe/about' } }")

patch('contact/page.tsx',
    "export const metadata: Metadata = { title: 'تماس و نشانی', description: 'نشانی و ساعت کاری کافه کتاب برداشت در ساری' }",
    "export const metadata: Metadata = { title: 'تماس و نشانی', description: 'نشانی و ساعت کاری کافه کتاب برداشت در ساری', alternates: { canonical: 'https://www.bardashtt.com/cafe/contact' } }")

# صفحهٔ اصلی متادیتا نداشت
p = root / 'page.tsx'
s = p.read_text(encoding='utf-8')
if 'export const metadata' not in s:
    anchor = "export const dynamic = 'force-dynamic'"
    assert anchor in s
    s = s.replace(anchor, "import type { Metadata } from 'next'\n\nexport const metadata: Metadata = {\n  alternates: { canonical: 'https://www.bardashtt.com/cafe' },\n}\n\n" + anchor, 1)
    p.write_text(s, encoding='utf-8')
    changed.append('page.tsx')

print('\n'.join(changed))
