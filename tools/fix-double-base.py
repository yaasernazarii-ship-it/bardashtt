import pathlib, re

root = pathlib.Path('/project/cafe-app/src')
changed = []

# فقط Link های JSX را هدف می‌گیریم: <Link ... href="/cafe/...">
link_re = re.compile(r'(<Link\b[^>]*?href=")/cafe(/[^"]*")')
link_re2 = re.compile(r'(<Link\b[^>]*?href=")/cafe(")')

for p in root.rglob('*.tsx'):
    s = p.read_text(encoding='utf-8')
    n = link_re.sub(r'\1\2', s)
    n = link_re2.sub(r'\1/\2', n)
    # <Link href="/cafe" ...> → <Link href="/" ...>
    n = n.replace('<Link href="/cafe" ', '<Link href="/" ')
    if n != s:
        p.write_text(n, encoding='utf-8')
        changed.append(str(p.relative_to(root)))

print('\n'.join(changed))
