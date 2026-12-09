#!/bin/bash
# نگهبان سایت: سلامت اپ، پاسخ‌دهی هر دو دامنه و تطابق IP با DNS را بررسی می‌کند و
# در صورت مشکل، در بله به مدیر خبر می‌دهد. هیچ مقدار محرمانه‌ای چاپ نمی‌شود.
#
# اصل مهم: تا وقتی اپ پایین است، هر دور دوباره تلاش می‌کند بالا بیاید؛ نه فقط
# بار اول. قبلاً اگر ری‌استارت اول موفق نمی‌شد، وضعیت در فایل ثبت می‌شد و
# اجراهای بعدی چون «تغییری» نمی‌دیدند هیچ کاری نمی‌کردند و سایت تا دخالت
# دستی پایین می‌ماند. هشدار هم تا وقتی مشکل ادامه دارد هر ۶ ساعت تکرار می‌شود.
set -u

ENV_FILE=/var/www/bardasht-nextjs/.env
STATE_FILE=/run/site-guard.state
PRIMARY=www.bardashtt.com
BACKUP=www.bardashtt.ir
REPEAT_ALERT_SEC=21600   # تکرار هشدار هر ۶ ساعت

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

# ── وضعیت دیتابیس ──────────────────────────────────────
# مهم: اپ حتی وقتی دیتابیس خاموش است صفحهٔ اصلی را با ۲۰۰ و متن‌های پیش‌فرض
# برمی‌گرداند، پس بررسی سلامت اپ این خرابی را نشان نمی‌دهد. اگر دیتابیس در
# دسترس نباشد، ورود کاربران و پنل و فرم‌ها از کار می‌افتند؛ باید جدا سنجیده شود.
db_ok() {
  pg_isready -q -h 127.0.0.1 -p 5432 2>/dev/null
}

if db_ok; then
  db=ok
else
  db=down
  # یک تلاش واقعی برای بالا آوردن کلاستر، پیش از خبر دادن.
  systemctl start postgresql 2>/dev/null || true
  sleep 5
  if db_ok; then
    db=ok
    db_recovered=1
  fi
fi

# ── وضعیت اپ؛ با تلاش مجدد واقعی ───────────────────────
if app_ok; then
  app=ok
else
  app=down
  # هر دور یک تلاش واقعی برای بالا آوردن اپ.
  systemctl restart bardasht-nextjs 2>/dev/null || true
  sleep 8
  if app_ok; then
    app=ok
    app_recovered=1
  fi
fi

if host_ok "$PRIMARY"; then primary=ok; else primary=down; fi
if host_ok "$BACKUP"; then backup=ok; else backup=down; fi

local_ip=$(ip -4 -o addr show scope global dev eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)
dns=$(dns_state "$PRIMARY" "$local_ip")

# ── تصمیم اعلان ────────────────────────────────────────
problems=()
[ "$db" = "down" ] && problems+=("db")
[ "$app" = "down" ] && problems+=("app")
[ "$primary" = "down" ] && [ "$app" = "ok" ] && problems+=("primary")
[ "$backup" = "down" ] && problems+=("backup")
[ "$dns" = "mismatch" ] && problems+=("dns-mismatch")
[ "$dns" = "unresolved" ] && problems+=("dns-unresolved")

signature="${problems[*]:-ok}"
now=$(date +%s)

prev_sig=""
prev_at=0
if [ -f "$STATE_FILE" ]; then
  prev_sig=$(sed -n '1p' "$STATE_FILE" 2>/dev/null)
  prev_at=$(sed -n '2p' "$STATE_FILE" 2>/dev/null)
  case "$prev_at" in ''|*[!0-9]*) prev_at=0 ;; esac
fi

send=0
if [ "$signature" != "$prev_sig" ]; then
  send=1                                   # تغییر وضعیت: همیشه خبر بده
elif [ "$signature" != "ok" ] && [ $((now - prev_at)) -ge "$REPEAT_ALERT_SEC" ]; then
  send=1                                   # مشکل ادامه‌دار: یادآوری دوره‌ای
fi
# اگر همین دور سایت یا دیتابیس را از خواب بیدار کردیم، حتماً خبر بده.
[ "${app_recovered:-0}" = "1" ] && send=1
[ "${db_recovered:-0}" = "1" ] && send=1

if [ "$send" = "1" ]; then
  # دیتابیس جدا گزارش می‌شود: سایت ممکن است ۲۰۰ بدهد ولی ورود و پنل و فرم‌ها
  # کار نکنند.
  if [ "$db" = "down" ]; then
    notify "🚨 دیتابیس سایت پاسخ نمی‌دهد: ورود کاربران، پنل مدیریت و فرم‌ها از کار می‌افتند. تلاش خودکار برای بالا آوردن انجام شد؛ هر ۵ دقیقه دوباره تلاش می‌شود."
  elif [ "${db_recovered:-0}" = "1" ]; then
    notify "🛠 دیتابیس سایت خودکار بازگردانده شد و دوباره در دسترس است."
  fi

  if [ "$app" = "down" ]; then
    notify "🚨 سایت در دسترس نیست: اپ روی سرور پاسخ نمی‌دهد و راه‌اندازی دوباره هم جواب نداد. هر ۵ دقیقه دوباره تلاش می‌شود."
  else
    [ "${app_recovered:-0}" = "1" ] && notify "🛠 سایت خودکار بازگردانده شد: اپ پاسخ نمی‌داد و دوباره راه افتاد."

    [ "$primary" = "down" ] && notify "🚨 دامنهٔ اصلی (${PRIMARY}) پاسخ نمی‌دهد، در حالی که اپ سالم است. nginx یا گواهی SSL را بررسی کنید. دامنهٔ پشتیبان ${BACKUP} فعال است."
    [ "$backup" = "down" ] && [ "$primary" = "ok" ] && notify "⚠️ دامنهٔ پشتیبان (${BACKUP}) پاسخ نمی‌دهد؛ نسخهٔ اصلی ${PRIMARY} سالم است."

    if [ "$dns" = "mismatch" ]; then
      notify "⚠️ IP سرور تغییر کرده است. IP فعلی ${local_ip} ولی ${PRIMARY} به آدرس دیگری اشاره می‌کند. رکورد DNS را به‌روز کنید تا سایت در دسترس بماند."
    elif [ "$dns" = "unresolved" ]; then
      notify "⚠️ ${PRIMARY} از روی سرور قابل resolve نیست؛ رکورد DNS را بررسی کنید."
    elif [ "$signature" = "ok" ] && [ -n "$prev_sig" ] && [ "$prev_sig" != "ok" ]; then
      notify "✅ سایت، دیتابیس و هر دو دامنه سالم هستند."
    fi
  fi

  printf '%s\n%s\n' "$signature" "$now" > "$STATE_FILE"
fi
