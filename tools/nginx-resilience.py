import re

path = '/etc/nginx/sites-enabled/bardasht'
src = open(path, encoding='utf-8').read()

# ۱) صفحهٔ نگهداری برای 502/503/504 — هنگام بیلد یا ری‌استارت اپ، کاربر
#    به‌جای صفحهٔ خطای nginx یک صفحهٔ فارسی با پیام روشن می‌بیند.
maintenance = """    error_page 502 503 504 /maintenance.html;
    location = /maintenance.html {
        root /var/www/bardasht-nextjs/public;
        add_header Cache-Control "no-store" always;
    }
"""

# ۲) OCSP stapling: مرورگرها و WebViewهای پشت فیلترشکن گاهی منتظر پاسخ
#    وضعیت گواهی می‌مانند؛ پاسخ از خود سرور می‌آید و تماس اضافه لازم نیست.
ocsp = """    ssl_stapling on;
    ssl_stapling_verify on;
    ssl_trusted_certificate /etc/letsencrypt/live/bardashtt.com/chain.pem;
    resolver 127.0.0.53 valid=300s;
    resolver_timeout 5s;
"""

anchors = [
    # بلوک دامنهٔ بدون www
    ('    location / {\n        return 301 https://www.bardashtt.com$request_uri;\n    }', maintenance),
    # بلوک اصلی www
    ("""    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;""", maintenance),
]

for anchor, block in anchors:
    count = src.count(anchor)
    if count != 1:
        raise SystemExit(f'anchor count={count}: {anchor[:50]!r}')
    src = src.replace(anchor, block + '\n' + anchor)

# OCSP را در هر دو server block دارای گواهی اضافه می‌کنیم (فقط یک‌بار در هر بلوک).
cert_line = '    ssl_certificate /etc/letsencrypt/live/bardashtt.com/fullchain.pem;'
parts = src.split(cert_line)
if len(parts) != 3:
    raise SystemExit(f'cert line count={len(parts) - 1}')
src = (parts[0] + cert_line + '\n' + ocsp + parts[1]
       + cert_line + '\n' + ocsp + parts[2])

open(path, 'w', encoding='utf-8').write(src)
print('patched maintenance + ocsp')
