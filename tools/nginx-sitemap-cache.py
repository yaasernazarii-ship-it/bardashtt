import pathlib, shutil

p = pathlib.Path('/etc/nginx/sites-enabled/bardasht')
s = p.read_text(encoding='utf-8')

block = """
    # نقشهٔ سایت: نسخهٔ سالم یک ساعت کش می‌شود و در قطعی اپ هم استفاده می‌شود.
    # دلیل: هر بار بیلد/ری‌استارت، اپ چند ثانیه خطا می‌دهد و گوگل همان لحظه
    # «Sitemap could not be read» ثبت می‌کند.
    location = /sitemap.xml {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache sitemap_cache;
        proxy_cache_valid 200 1h;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
        proxy_cache_lock on;
        proxy_hide_header Cache-Control;
        add_header Cache-Control "public, max-age=1800" always;
        add_header X-Sitemap-Cache $upstream_cache_status always;
    }

    # نقشهٔ سایت کافه (اپ جداگانه روی ۳۰۰۱) با همان منطق کش.
    location = /cafe/sitemap.xml {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_cache sitemap_cache;
        proxy_cache_valid 200 1h;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
        proxy_cache_lock on;
        proxy_hide_header Cache-Control;
        add_header Cache-Control "public, max-age=1800" always;
        add_header X-Sitemap-Cache $upstream_cache_status always;
    }
"""

anchor = "    location ^~ /cafe/ {"
assert anchor in s
assert 'location = /sitemap.xml' not in s

shutil.copy('/etc/nginx/sites-enabled/bardasht', '/root/bardasht-nginx.bak-sitemap')
p.write_text(s.replace(anchor, block + anchor, 1), encoding='utf-8')
print('inserted')
