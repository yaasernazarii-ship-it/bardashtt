#!/bin/bash
# فعال‌سازی دامنهٔ قدیمی کافه روی سرور جدید — بعد از اینکه DNS به این سرور اشاره کرد.
# پیش‌نیاز: رکورد A برای cafebardashtt.ir و www.cafebardashtt.ir به 94.101.187.37 باشد.
set -e

DOMAIN=cafebardashtt.ir
WEBROOT=/var/www/certbot
CONF=/etc/nginx/sites-enabled/cafebardashtt.ir.conf

echo "== بررسی DNS =="
IP=$(getent hosts $DOMAIN | awk '{print $1}' | head -1)
echo "$DOMAIN -> ${IP:-نامشخص}"
if [ "$IP" != "94.101.187.37" ]; then
  echo "DNS هنوز به این سرور اشاره نمی‌کند؛ صدور گواهی شکست می‌خورد. متوقف شد."
  exit 1
fi

echo "== صدور گواهی =="
certbot certonly --webroot -w "$WEBROOT" \
  -d "$DOMAIN" -d "www.$DOMAIN" \
  --non-interactive --agree-tos --keep-until-expiring \
  --deploy-hook "systemctl reload nginx"

echo "== افزودن بلوک ۴۴۳ =="
python3 - "$CONF" <<'PY'
import sys, pathlib
p = pathlib.Path(sys.argv[1])
s = p.read_text(encoding='utf-8')
if 'listen 443' in s:
    print('بلوک ۴۴۳ از قبل هست؛ رد شد.')
    sys.exit(0)
block = '''
# نسخهٔ HTTPS — بعد از صدور گواهی فعال می‌شود.
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name cafebardashtt.ir www.cafebardashtt.ir;

    ssl_certificate /etc/letsencrypt/live/cafebardashtt.ir/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/cafebardashtt.ir/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type text/plain;
    }

    location = / {
        return 301 https://www.bardashtt.com/cafe;
    }
    location / {
        return 301 https://www.bardashtt.com/cafe$request_uri;
    }
}
'''
p.write_text(s.rstrip() + '\n' + block, encoding='utf-8')
print('بلوک ۴۴۳ اضافه شد.')
PY

echo "== تست و بارگذاری =="
nginx -t
systemctl reload nginx

echo "== بررسی نهایی =="
for p in / /menu /admin/login; do
  printf '%-14s ' "$p"
  curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}\n' "https://$DOMAIN$p" || true
done
echo "تمام."
