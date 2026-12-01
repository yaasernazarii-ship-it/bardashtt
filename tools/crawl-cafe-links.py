import re, ssl, urllib.request
from collections import defaultdict

ctx = ssl.create_default_context()
BASE = "https://www.bardashtt.com"
START = ["/cafe", "/cafe/menu", "/cafe/culture", "/cafe/about", "/cafe/contact", "/cafe/admin/login", "/cafe/qr"]

link_re = re.compile(r'href="(/cafe[^"#]*)"')

seen = {}
queue = list(START)
visited = set()
broken = defaultdict(list)

while queue:
    path = queue.pop(0)
    if path in visited:
        continue
    visited.add(path)
    try:
        r = urllib.request.urlopen(BASE + path, timeout=25, context=ctx)
        code = r.status
        html = r.read().decode("utf-8", "ignore")
    except Exception as e:
        code = getattr(e, "code", "ERR")
        html = ""
    if code != 200:
        broken[code].append(path)
        continue
    for href in set(link_re.findall(html)):
        if href.startswith("/cafe/_next") or "/api/" in href or href.startswith("/cafe/uploads"):
            continue
        if href not in visited:
            queue.append(href)

print("pages visited:", len(visited))
print("broken:", dict(broken) if broken else "none")
