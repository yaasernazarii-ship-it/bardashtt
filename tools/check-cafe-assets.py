import re, urllib.request, ssl

ctx = ssl.create_default_context()
pages = ["/cafe", "/cafe/menu", "/cafe/culture", "/cafe/about", "/cafe/contact", "/cafe/admin/login"]
pattern = re.compile(r'(?:src|href)="(/cafe/[^"?#]+\.(?:css|js|webp|jpeg|jpg|png|svg|ttf|woff2?|ico))"')

seen = {}
for p in pages:
    try:
        html = urllib.request.urlopen("https://www.bardashtt.com" + p, timeout=25, context=ctx).read().decode("utf-8", "ignore")
    except Exception as e:
        print(p, "ERR", e)
        continue
    for u in set(pattern.findall(html)):
        seen.setdefault(u, set()).add(p)

print("unique static assets:", len(seen))
bad = 0
for u in sorted(seen):
    try:
        code = urllib.request.urlopen("https://www.bardashtt.com" + u, timeout=20, context=ctx).status
    except Exception as e:
        code = getattr(e, "code", "ERR")
    if code != 200:
        bad += 1
        print("BAD", code, u, sorted(seen[u]))
print("broken:", bad)
