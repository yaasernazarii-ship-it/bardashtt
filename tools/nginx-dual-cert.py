import re

path = '/etc/nginx/sites-enabled/bardasht'
src = open(path, encoding='utf-8').read()

ecdsa_cert = '    ssl_certificate /etc/letsencrypt/live/bardashtt.com/fullchain.pem;'
rsa_cert = '    ssl_certificate /etc/letsencrypt/live/bardashtt-rsa/fullchain.pem;'
ecdsa_key = '    ssl_certificate_key /etc/letsencrypt/live/bardashtt.com/privkey.pem;'
rsa_key = '    ssl_certificate_key /etc/letsencrypt/live/bardashtt-rsa/privkey.pem;'

if src.count(ecdsa_cert) != 2 or src.count(ecdsa_key) != 2:
    raise SystemExit(f'counts cert={src.count(ecdsa_cert)} key={src.count(ecdsa_key)}')

# گواهی RSA پیش از ECDSA می‌آید تا nginx آن را گزینهٔ پیش‌فرض بگیرد و کلاینت‌های
# قدیمی و WebViewهای اندروید زنجیرهٔ کوتاه و آشنا را دریافت کنند. کلاینت‌های مدرن
# خودشان گواهی ECDSA را انتخاب می‌کنند.
src = src.replace(ecdsa_cert, rsa_cert + '\n' + ecdsa_cert)
src = src.replace(ecdsa_key, rsa_key + '\n' + ecdsa_key)
open(path, 'w', encoding='utf-8').write(src)
print('added rsa certificate before ecdsa in both blocks')
