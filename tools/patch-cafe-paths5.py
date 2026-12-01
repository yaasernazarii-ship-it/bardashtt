import pathlib
root = pathlib.Path('/project/cafe-app')
changed=[]

def edit(rel, pairs):
    p = root/rel; s=p.read_text(encoding='utf-8'); o=s
    for a,b in pairs:
        assert a in s, f'{rel}: missing {a[:70]}'
        s=s.replace(a,b)
    if s!=o: p.write_text(s,encoding='utf-8'); changed.append(rel)

# AboutWorld: تصاویر پنل که ممکن است مسیر خام داشته باشند
edit('src/components/AboutWorld.tsx', [
    ("src={images[chapter.id]}", "src={withCafeBase(images[chapter.id])}"),
])
p = root/'src/components/AboutWorld.tsx'
s = p.read_text(encoding='utf-8')
if 'withCafeBase }' not in s:
    s = s.replace("from 'lucide-react'", "from 'lucide-react'\nimport { withCafeBase } from '@/lib/cafe-path'", 1)
    p.write_text(s, encoding='utf-8')

# admin products: عکس محصول از پنل
edit('src/app/admin/products/page.tsx', [
    ("<img src={product.image}", "<img src={withCafeBase(product.image)}"),
])
p = root/'src/app/admin/products/page.tsx'
s = p.read_text(encoding='utf-8')
if 'withCafeBase }' not in s:
    lines = s.split('\n')
    for i,l in enumerate(lines):
        if l.startswith('import '):
            last = i
    lines.insert(last+1, "import { withCafeBase } from '@/lib/cafe-path'")
    p.write_text('\n'.join(lines), encoding='utf-8')

# admin content preview
edit('src/app/admin/content/page.tsx', [
    ("{block.image && <img src={block.image}", "{block.image && <img src={withCafeBase(block.image)}"),
    ("{block.video && <video src={block.video}", "{block.video && <video src={withCafeBase(block.video)}"),
])
p = root/'src/app/admin/content/page.tsx'
s = p.read_text(encoding='utf-8')
if 'withCafeBase }' not in s:
    lines = s.split('\n')
    last = max(i for i,l in enumerate(lines) if l.startswith('import '))
    lines.insert(last+1, "import { withCafeBase } from '@/lib/cafe-path'")
    p.write_text('\n'.join(lines), encoding='utf-8')
changed.append('admin content/products imports')
print('\n'.join(changed))
