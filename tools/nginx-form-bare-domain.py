import re

path = '/etc/nginx/sites-enabled/bardasht'
src = open(path, encoding='utf-8').read()

marker = """    location / {
        return 301 https://www.bardashtt.com$request_uri;
    }"""

block = """    # لینک فرم عمومی و فایل‌های لازمش روی دامنهٔ بدون www مستقیم سرو می‌شوند.
    # دلیل: صفحه‌های /f/ با لینک مستقیم و بیشتر داخل مرورگر خودِ پیام‌رسان‌ها باز
    # می‌شوند؛ پرش ۳۰۱ بین دو میزبان در WebView اندروید اینستاگرام گاهی به صفحهٔ
    # خطای بارگذاری می‌رسد. مهم‌تر اینکه ارسال فرم (POST) هم با ۳۰۱ به GET تبدیل
    # می‌شد و پاسخ کاربر از دست می‌رفت. این صفحه‌ها noindex هستند، پس نسخهٔ تکراری
    # برای گوگل ساخته نمی‌شود.
    location ^~ /f/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 42m;
    }

    location ^~ /_next/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /media/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /uploads/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

""" + marker

if src.count(marker) != 1:
    raise SystemExit(f'marker count = {src.count(marker)}; aborting')

open(path, 'w', encoding='utf-8').write(src.replace(marker, block))
print('inserted')
