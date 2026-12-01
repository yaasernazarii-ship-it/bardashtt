import re, ssl, urllib.request, os

ctx = ssl.create_default_context()
BASE = "https://www.cafebardashtt.ir"
PAGES = ["/", "/menu", "/culture", "/about", "/contact"]
OUT = "/project/cafe-data-migration/old-uploads"
os.makedirs(OUT, exist_ok=True)

refs = set()
for p in PAGES:
    try:
        html = urllib.request.urlopen(BASE + p, timeout=25, context=ctx).read().decode("utf-8", "ignore")
    except Exception as e:
        print("ERR page", p, e)
        continue
    found = set(re.findall(r'/uploads/[A-Za-z0-9._-]+', html))
    refs |= found
    print(p, "->", len(found), "upload refs")

print("total unique upload refs:", len(refs))
for u in sorted(refs):
    name = os.path.basename(u)
    dest = os.path.join(OUT, name)
    try:
        data = urllib.request.urlopen(BASE + u, timeout=30, context=ctx).read()
        open(dest, "wb").write(data)
        print("OK", name, len(data))
    except Exception as e:
        print("FAIL", u, e)
