#!/bin/bash
# نگهبان سایت: سلامت اپ و تطابق IP عمومی با DNS را بررسی می‌کند و در صورت
# تغییر وضعیت، در بله به مدیر خبر می‌دهد. هیچ مقدار محرمانه‌ای چاپ نمی‌شود.
set -u

ENV_FILE=/var/www/bardasht-nextjs/.env
STATE_FILE=/run/site-guard.state
DOMAIN=www.bardashtt.com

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

# ۱) اپ روی پورت ۳۰۰۰ پاسخ می‌دهد؟
if app_ok; then app=ok; else app=down; fi

# ۲) IP عمومی کارت شبکه با رکورد DNS یکی است؟ (IP سرور DHCP است و ممکن است عوض شود)
local_ip=$(ip -4 -o addr show scope global dev eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)
dns_ip=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')
if [ -n "$local_ip" ] && [ -n "$dns_ip" ] && [ "$local_ip" = "$dns_ip" ]; then
  dns=ok
elif [ -z "$dns_ip" ]; then
  dns=unresolved
else
  dns=mismatch
fi

current="app=$app dns=$dns"
previous=$(cat "$STATE_FILE" 2>/dev/null || echo "")

if [ "$current" != "$previous" ]; then
  if [ "$app" = "down" ]; then
    # یک تلاش خودکار برای بازگرداندن اپ، پیش از خبر دادن.
    systemctl restart bardasht-nextjs
    sleep 8
    if app_ok; then
      notify "🛠 سایت خودکار بازگردانده شد: اپ پاسخ نمی‌داد و دوباره راه افتاد."
      current="app=ok dns=$dns"
    else
      notify "🚨 سایت در دسترس نیست: اپ روی سرور پاسخ نمی‌دهد و راه‌اندازی دوباره هم جواب نداد."
    fi
  fi
  if [ "$dns" = "mismatch" ]; then
    notify "⚠️ IP سرور تغییر کرده است. IP فعلی ${local_ip} ولی ${DOMAIN} به ${dns_ip} اشاره می‌کند. رکورد DNS را به‌روز کنید تا سایت در دسترس بماند."
  elif [ "$dns" = "unresolved" ]; then
    notify "⚠️ ${DOMAIN} از روی سرور قابل resolve نیست؛ رکورد DNS را بررسی کنید."
  elif [ -n "$previous" ] && [ "$app" = "ok" ]; then
    notify "✅ سایت سالم است."
  fi
  echo "$current" > "$STATE_FILE"
fi
