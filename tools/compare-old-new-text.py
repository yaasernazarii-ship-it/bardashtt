import re, ssl, urllib.request, difflib

ctx = ssl.create_default_context()

def text_of(url):
    html = urllib.request.urlopen(url, timeout=30, context=ctx).read().decode("utf-8", "ignore")
    html = re.sub(r'<script.*?</script>', '', html, flags=re.S)
    html = re.sub(r'<style.*?</style>', '', html, flags=re.S)
    t = re.sub(r'<[^>]+>', '\n', html)
    lines = [l.strip() for l in t.split('\n') if l.strip()]
    return lines

pairs = [("/", "/cafe"), ("/menu", "/cafe/menu"), ("/about", "/cafe/about"), ("/contact", "/cafe/contact")]
for old_p, new_p in pairs:
    try:
        a = text_of("https://www.cafebardashtt.ir" + old_p)
        b = text_of("https://www.bardashtt.com" + new_p)
    except Exception as e:
        print(old_p, "ERR", e)
        continue
    only_old = [l for l in a if l not in b]
    print(f"\n=== {old_p} vs {new_p} ===")
    print("old lines:", len(a), "new lines:", len(b), "lines only in old:", len(only_old))
    for l in only_old[:12]:
        print("  OLD-ONLY:", l[:90])
