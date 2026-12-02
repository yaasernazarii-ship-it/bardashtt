#!/bin/bash
# نگهبان سایت: سلامت اپ، پاسخ‌دهی هر دو دامنه و تطابق IP با DNS را بررسی می‌کند و
# در صورت تغییر وضعیت، در بله به مدیر خبر می‌دهد. هیچ مقدار محرمانه‌ای چاپ نمی‌شود.
set -u

ENV_FILE=/var/www/bardasht-nextjs/.env
STATE_FILE=/run/site-guard.state
PRIMARY=www.bardashtt.com
BACKUP=www.bardashtt.ir

read_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | head -1 | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

token=$(read_env BALE_BOT_TOKEN)
chat=$(read_env BALE_CHAT_ID)

notify() {
  [ -n "${token:-}" ] && [ -n "${chat:-}" ] || return 0
  curl -s -m 15 -o /dev/null -X POST "https://tapi.bale.ai/bot${token}/sendMessage" \
    -H 'Content-Type: application/json' \
    -d "{\"chat_id\":\"${chat}\",\"text\":\"$1\"}"
}

app_ok() {
  curl -s -m 8 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/ | grep -q '^200$'
}

# پاسخ‌دهی عمومی هر دامنه از مسیر nginx و TLS بررسی می‌شود، بدون وابستگی به DNS بیرونی.
host_ok() {
  curl -s -m 10 -o /dev/null -w '%{http_code}' --resolve "$1:443:127.0.0.1" "https://$1/" | grep -q '^200$'
}

dns_state() {
  local domain=$1 local_ip=$2
  local dns_ip
  dns_ip=$(getent ahostsv4 "$domain" 2>/dev/null | awk 'NR==1{print $1}')
  if [ -z "$dns_ip" ]; then echo unresolved
  elif [ "$local_ip" = "$dns_ip" ]; then echo ok
  else echo mismatch; fi
}

if app_ok; then app=ok; else app=down; fi
if host_ok "$PRIMARY"; then primary=ok; else primary=down; fi
if host_ok "$BACKUP"; then backup=ok; else backup=down; fi

local_ip=$(ip -4 -o addr show scope global dev eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)
dns=$(dns_state "$PRIMARY" "$local_ip")

current="app=$app primary=$primary backup=$backup dns=$dns"
previous=$(cat "$STATE_FILE" 2>/dev/null || echo "")

if [ "$current" != "$previous" ]; then
  if [ "$app" = "down" ]; then
    # یک تلاش خودکار برای بازگرداندن اپ، پیش از خبر دادن.
    systemctl restart bardasht-nextjs
    sleep 8
    if app_ok; then
      notify "🛠 سایت خودکار بازگردانده شد: اپ پاسخ نمی‌داد و دوباره راه افتاد."
      app=ok
      current="app=ok primary=$primary backup=$backup dns=$dns"
    else
      notify "🚨 سایت در دسترس نیست: اپ روی سرور پاسخ نمی‌دهد و راه‌اندازی دوباره هم جواب نداد."
    fi
  fi

  if [ "$primary" = "down" ] && [ "$app" = "ok" ]; then
    notify "🚨 دامنهٔ اصلی (${PRIMARY}) پاسخ نمی‌دهد، در حالی که اپ سالم است. nginx یا گواهی SSL را بررسی کنید. دامنهٔ پشتیبان ${BACKUP} فعال است."
  elif [ "$backup" = "down" ]; then
    notify "⚠️ دامنهٔ پشتیبان (${BACKUP}) پاسخ نمی‌دهد؛ نسخهٔ اصلی ${PRIMARY} سالم است."
  fi

  if [ "$dns" = "mismatch" ]; then
    notify "⚠️ IP سرور تغییر کرده است. IP فعلی ${local_ip} ولی ${PRIMARY} به آدرس دیگری اشاره می‌کند. رکورد DNS را به‌روز کنید تا سایت در دسترس بماند."
  elif [ "$dns" = "unresolved" ]; then
    notify "⚠️ ${PRIMARY} از روی سرور قابل resolve نیست؛ رکورد DNS را بررسی کنید."
  elif [ -n "$previous" ] && [ "$app" = "ok" ] && [ "$primary" = "ok" ] && [ "$backup" = "ok" ]; then
    notify "✅ سایت و هر دو دامنه سالم هستند."
  fi

  echo "$current" > "$STATE_FILE"
fi
