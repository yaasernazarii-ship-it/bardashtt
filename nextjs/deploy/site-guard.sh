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
EXT_FILE=/run/site-guard.ext        # کش نتیجهٔ سنجش بیرونی
EXT_TTL=600                         # هر ۱۰ دقیقه یک سنجش واقعی از اینترنت
INBOUND_STRIKES=/run/site-guard.inbound   # دورهای متوالیِ قطعی مسیر ورودی
BLACKOUT_FILE=/run/site-guard.blackout    # زمان شروع قطعی کامل مسیر شبکه
RX_FILE=/run/site-guard.rx                # آخرین شمارندهٔ بایت ورودی و زمان آن
NUDGE_FILE=/run/site-guard.nudge          # آخرین تمدید شبکه در قطعی کامل
OUTAGE_LOG=/var/log/bardasht-net-outages.log
BLACKOUT_NUDGE_SEC=2700                   # حداکثر یک تمدید هر ۴۵ دقیقه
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

# ── دسترسی واقعی از اینترنت ─────────────────────────────
# host_ok فقط از loopback می‌پرسد. اگر مسیر ورودی از اینترنت قطع شود ولی
# nginx و اپ سالم باشند، همه چیز «ok» دیده می‌شود. در ۲۰۲۶-۱۲-۱۳ همین اتفاق
# افتاد: سایت حدود ۶ ساعت از بیرون قطع بود، ترافیک ورودی صفر شد، ولی هیچ
# هشداری نیامد چون همهٔ بررسی‌ها از داخل سرور انجام می‌شد. اینجا از چند گرهٔ
# بیرونی پرسیده می‌شود. نتیجه ۱۰ دقیقه کش می‌شود تا به محدودیت نرخ نخوریم.
#
# اصل مهم: فقط نتیجهٔ قطعی و کامل «down» پذیرفته می‌شود. گره‌ای که هنوز پاسخ
# نداده یا خطای سرویس سنجش داده، «قطع» حساب نمی‌شود و برای «down» باید
# دست‌کم دو گرهٔ مستقل خطای قطعی (پاسخ غیر ۲۰۰ یا تایم‌اوت) بدهند.
ext_parse() {
  python3 -c '
import sys, json
try:
    d = json.load(sys.stdin)
except Exception:
    print("pending"); sys.exit()
if not isinstance(d, dict):
    print("pending"); sys.exit()
oks = fails = pending = 0
for v in d.values():
    # نود بدون نتیجه یا نتیجهٔ ناقص یعنی سنجش هنوز تمام نشده؛ هرگز «قطع» حساب نمی‌شود.
    if not isinstance(v, list) or not v:
        pending += 1; continue
    r = v[0]
    if not isinstance(r, list) or not r:
        pending += 1; continue
    status = r[0]
    if status == 1:
        oks += 1
    elif status == 0:
        fails += 1
    else:
        pending += 1
if oks > 0:
    print("ok")
elif pending > 0:
    print("pending")
elif fails >= 2:
    print("down")
else:
    print("unknown")
' 2>/dev/null || echo unknown
}

ext_probe() {
  local resp rid result verdict i
  resp=$(curl -s -m 15 -H 'Accept: application/json' \
    "https://check-host.net/check-http?host=https%3A%2F%2F${PRIMARY}%2F&max_nodes=3" 2>/dev/null) || { echo unknown; return; }
  rid=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("request_id",""))' 2>/dev/null)
  [ -n "$rid" ] || { echo unknown; return; }
  verdict=pending
  for i in 1 2 3 4 5 6; do
    sleep 5
    result=$(curl -s -m 10 -H 'Accept: application/json' "https://check-host.net/check-result/${rid}" 2>/dev/null)
    verdict=$(printf '%s' "$result" | ext_parse)
    [ "$verdict" != "pending" ] && break
  done
  case "$verdict" in ok|down) echo "$verdict" ;; *) echo unknown ;; esac
}

# خروجی: "<وضعیت> <تازه؟>" — تازه یعنی همین اجرا سنجش واقعی انجام شده، نه کش.
ext_state() {
  local now cached_at cached_val v
  now=$(date +%s)
  cached_at=0; cached_val=""
  if [ -f "$EXT_FILE" ]; then
    cached_at=$(sed -n '1p' "$EXT_FILE" 2>/dev/null)
    cached_val=$(sed -n '2p' "$EXT_FILE" 2>/dev/null)
    case "$cached_at" in ''|*[!0-9]*) cached_at=0 ;; esac
  fi
  if [ -n "$cached_val" ] && [ "$cached_val" != "unknown" ] && [ $((now - cached_at)) -lt "$EXT_TTL" ]; then
    echo "$cached_val 0"; return
  fi
  v=$(ext_probe)
  # فقط نتیجهٔ قطعی کش می‌شود؛ «unknown» یعنی سرویس سنجش در دسترس نبود و
  # نباید مثل «سالم» یا «خراب» تلقی شود.
  if [ "$v" != "unknown" ]; then
    printf '%s\n%s\n' "$(date +%s)" "$v" > "$EXT_FILE"
    echo "$v 1"; return
  fi
  echo "$v 0"
}

# اعلام دوبارهٔ آدرس به شبکه و تمدید اجارهٔ DHCP. اگر ترافیک ورودی به خاطر
# کهنه‌شدن ARP یا NAT در سمت شبکه گم شود، این کار معمولاً مسیر را برمی‌گرداند
# و اتصال موجود را نمی‌بندد.
net_nudge() {
  local ip
  ip=$(ip -4 -o addr show scope global dev eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)
  if command -v arping >/dev/null 2>&1 && [ -n "$ip" ]; then
    arping -A -c 3 -I eth0 "$ip" >/dev/null 2>&1 || true
  fi
  timeout 15 networkctl renew eth0 >/dev/null 2>&1 || true
  logger -t site-guard "${1:-inbound down}: sent GARP and renewed DHCP lease on eth0"
}

# ── قطعی کامل مسیر شبکه ─────────────────────────────────
# در قطعی‌های ۲۰۲۶-۱۲-۲۰ تا ۲۰۲۷-۰۱-۰۱ شبکه از سمت زیرساخت کامل قطع می‌شد:
# بایت ورودی کارت شبکه برای ساعت‌ها صفر می‌ماند و DNS هم جواب نمی‌داد. چون
# سنجش بیرونی (ext_probe) خودش به اینترنت نیاز دارد، در این حالت «unknown»
# می‌شد و نگهبان هیچ اقدامی نمی‌کرد و هیچ سابقه‌ای هم ثبت نمی‌شد. اینجا با
# شمارندهٔ بایت ورودی (rx_bytes) که مستقل از DNS و اینترنت است تشخیص داده
# می‌شود؛ زمان شروع و پایان قطعی برای پیگیری با ابرآروان ثبت می‌شود و تمدید
# آرام شبکه (بدون ری‌استارت systemd-networkd) حداکثر هر ۴۵ دقیقه انجام می‌شود.
net_blackout_check() {
  local now rx_prev rx_at rx_now delta elapsed
  now=$(date +%s)
  rx_now=$(cat /sys/class/net/eth0/statistics/rx_bytes 2>/dev/null || echo 0)
  rx_prev=0; rx_at=0
  if [ -f "$RX_FILE" ]; then
    rx_prev=$(sed -n '1p' "$RX_FILE" 2>/dev/null)
    rx_at=$(sed -n '2p' "$RX_FILE" 2>/dev/null)
  fi
  case "$rx_prev" in ''|*[!0-9]*) rx_prev=0 ;; esac
  case "$rx_at" in ''|*[!0-9]*) rx_at=0 ;; esac
  printf '%s\n%s\n' "$rx_now" "$now" > "$RX_FILE"
  delta=$((rx_now - rx_prev))
  elapsed=$((now - rx_at))
  if [ "$rx_prev" -gt 0 ] && [ "$elapsed" -ge 240 ] && [ "$delta" -lt 300 ] &&
     [ "$dns" = "unresolved" ] && [ "$ext" != "ok" ]; then
    if [ ! -f "$BLACKOUT_FILE" ]; then
      date +%s > "$BLACKOUT_FILE"
      logger -t site-guard "network blackout detected: rx delta ${delta}B in ${elapsed}s, dns unresolved"
    fi
    local last_nudge=0
    [ -f "$NUDGE_FILE" ] && last_nudge=$(cat "$NUDGE_FILE" 2>/dev/null || echo 0)
    case "$last_nudge" in ''|*[!0-9]*) last_nudge=0 ;; esac
    if [ $((now - last_nudge)) -ge "$BLACKOUT_NUDGE_SEC" ]; then
      echo "$now" > "$NUDGE_FILE"
      net_nudge "network blackout"
    fi
  elif [ -f "$BLACKOUT_FILE" ]; then
    local started dur hours
    started=$(cat "$BLACKOUT_FILE" 2>/dev/null || echo 0)
    case "$started" in ''|*[!0-9]*) started=0 ;; esac
    rm -f "$BLACKOUT_FILE"
    if [ "$started" -gt 0 ] && [ $((now - started)) -ge 600 ]; then
      dur=$((now - started))
      hours=$(awk -v s="$dur" 'BEGIN{printf "%.1f", s/3600}')
      printf '%s\t%s\t%s\tduration=%ss\n' \
        "$(date -u -d "@$started" +%Y-%m-%dT%H:%M:%SZ)" \
        "$(date -u -d "@$now" +%Y-%m-%dT%H:%M:%SZ)" \
        "${hours}h" "$dur" >> "$OUTAGE_LOG" 2>/dev/null || true
      logger -t site-guard "network blackout recovered after ${dur}s"
      BLACKOUT_MSG="⚠️ قطعی کامل شبکه برطرف شد: از $(date -u -d "@$started" +%Y-%m-%d\ %H:%M) تا $(date -u -d "@$now" +%H:%M) به وقت UTC (حدود ${hours} ساعت). سرور و سایت سالم بودند؛ مشکل از مسیر شبکهٔ زیرساخت بود."
    fi
  fi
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

# ── مسیر ورودی از اینترنت ──────────────────────────────
# فقط وقتی معنا دارد که خودِ سرور سالم باشد؛ اگر اپ یا nginx خراب باشد،
# گزارش جدا و دقیق‌تری برای همان مشکل وجود دارد.
ext=unknown
inbound_strikes=0
if [ "$app" = "ok" ] && [ "$primary" = "ok" ]; then
  ext_pair=$(ext_state)
  ext="${ext_pair%% *}"
  ext_fresh="${ext_pair##* }"
  if [ "$ext" = "down" ]; then
    # فقط سنجش تازه یک «دور» تازه حساب می‌شود؛ نتیجهٔ کش‌شده نباید همان
    # قطعی را دوباره بشمارد، وگرنه یک نتیجهٔ منفی چند بار پشت سر هم شبکه
    # را ری‌استارت می‌کند در حالی که سایت سالم است.
    if [ "$ext_fresh" = "1" ]; then
      inbound_strikes=$(cat "$INBOUND_STRIKES" 2>/dev/null || echo 0)
      case "$inbound_strikes" in ''|*[!0-9]*) inbound_strikes=0 ;; esac
      inbound_strikes=$((inbound_strikes + 1))
      echo "$inbound_strikes" > "$INBOUND_STRIKES"
      net_nudge
      # اگر دو سنجش تازهٔ پیاپی (حدود ۲۰ دقیقه) جواب نداد، اتصال شبکه را از نو
      # برقرار می‌کنیم. این کار یک قطع کوتاه دارد، ولی وقتی سایت از بیرون قطع
      # است و مسیر برنگشته، تنها اقدامی است که از سمت سرور ممکن است.
      if [ "$inbound_strikes" -ge 2 ]; then
        logger -t site-guard "inbound still down after nudges; restarting systemd-networkd"
        systemctl restart systemd-networkd 2>/dev/null || true
        sleep 10
        echo 0 > "$INBOUND_STRIKES"
        rm -f "$EXT_FILE"
      fi
    fi
  else
    echo 0 > "$INBOUND_STRIKES"
  fi
fi

# تشخیص قطعی کامل شبکه حتی وقتی سنجش بیرونی ممکن نیست؛ مستقل از نتیجهٔ بالا.
BLACKOUT_MSG=""
net_blackout_check

# ── تصمیم اعلان ────────────────────────────────────────
problems=()
[ "$db" = "down" ] && problems+=("db")
[ "$app" = "down" ] && problems+=("app")
[ "$primary" = "down" ] && [ "$app" = "ok" ] && problems+=("primary")
[ "$backup" = "down" ] && problems+=("backup")
[ "$dns" = "mismatch" ] && problems+=("dns-mismatch")
[ "$dns" = "unresolved" ] && problems+=("dns-unresolved")
[ "$ext" = "down" ] && problems+=("inbound")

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
[ -n "$BLACKOUT_MSG" ] && send=1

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

    # قطعی کامل شبکهٔ زیرساخت: نه بسته‌ای می‌رسد و نه DNS جواب می‌دهد.
    if [ -f "$BLACKOUT_FILE" ]; then
      notify "🚨 قطعی کامل شبکه: هیچ بسته‌ای از اینترنت به سرور نمی‌رسد و DNS هم جواب نمی‌دهد. سرور و سایت سالم‌اند؛ مشکل از مسیر شبکهٔ زیرساخت است. زمان شروع و پایان در سرور ثبت می‌شود؛ این مورد را به ابرآروان گزارش دهید."
    elif [ -n "$BLACKOUT_MSG" ]; then
      notify "$BLACKOUT_MSG"
    fi

    # قطعی مسیر ورودی: سرور و اپ سالم‌اند، ولی از اینترنت کسی به سایت نمی‌رسد.
    # این حالت از داخل سرور دیده نمی‌شود و قبلاً هشدار نداشت.
    if [ "$ext" = "down" ] && [ ! -f "$BLACKOUT_FILE" ]; then
      notify "🚨 سایت از اینترنت در دسترس نیست: سرور و اپ سالم‌اند، ولی بازدیدکننده‌ها به سایت نمی‌رسند (مسیر ورودی شبکه قطع است). تمدید شبکه انجام شد؛ اگر ادامه داشت به ابرآروان اطلاع دهید."
    fi

    if [ "$dns" = "mismatch" ]; then
      notify "⚠️ IP سرور تغییر کرده است. IP فعلی ${local_ip} ولی ${PRIMARY} به آدرس دیگری اشاره می‌کند. رکورد DNS را به‌روز کنید تا سایت در دسترس بماند."
    elif [ "$dns" = "unresolved" ] && [ ! -f "$BLACKOUT_FILE" ] && [ -z "$BLACKOUT_MSG" ]; then
      notify "⚠️ ${PRIMARY} از روی سرور قابل resolve نیست؛ رکورد DNS را بررسی کنید."
    elif [ "$signature" = "ok" ] && [ -n "$prev_sig" ] && [ "$prev_sig" != "ok" ] && [ -z "$BLACKOUT_MSG" ]; then
      notify "✅ سایت، دیتابیس و هر دو دامنه سالم هستند."
    fi
  fi

  printf '%s\n%s\n' "$signature" "$now" > "$STATE_FILE"
fi
