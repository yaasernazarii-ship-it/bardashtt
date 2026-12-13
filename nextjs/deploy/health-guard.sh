#!/bin/bash
# نگهبان سلامت بلندمدت — نقطه AI / خانوادهٔ برداشت
# ---------------------------------------------------------------
# site-guard فقط «آیا سایت جواب می‌دهد؟» را می‌پاید. این اسکریپت چیزهایی را
# می‌پاید که معمولاً بعد از ماه‌ها بی‌سروصدا سایت را می‌خوابانند:
#   • پر شدن دیسک (لاگ‌ها، بیلدهای قدیمی، پشتیبان‌ها)
#   • کم شدن حافظهٔ آزاد
#   • قدیمی شدن پشتیبان دیتابیس (پشتیبانِ خرابِ بی‌صدا)
#   • نزدیک شدن انقضای گواهی SSL
#   • ری‌استارت‌های پشت‌سرهم سرویس (نشتی/کرش حلقه‌ای)
# فقط می‌خواند و خبر می‌دهد؛ تنها کار خودکارش پاک‌سازیِ چیزهای تکراریِ
# بازسازی‌شدنی است (بیلدهای کهنه) و آن هم فقط وقتی دیسک واقعاً پر شده باشد.
set -u

ENV_FILE=/var/www/bardasht-nextjs/.env
APP_DIR=/var/www/bardasht-nextjs
BACKUP_DIR=/home/ubuntu/db-backups
LOG=/var/log/bardasht-health.log
STATE=/var/lib/bardasht-health.state
DOMAIN=www.bardashtt.com

read_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | head -1 | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

notify() {
  local token chat
  token=$(read_env BALE_BOT_TOKEN)
  chat=$(read_env BALE_CHAT_ID)
  [ -n "${token:-}" ] && [ -n "${chat:-}" ] || return 0
  curl -s -m 15 -o /dev/null -X POST "https://tapi.bale.ai/bot${token}/sendMessage" \
    -H 'Content-Type: application/json' \
    -d "{\"chat_id\":\"${chat}\",\"text\":\"$1\"}"
}

log() { echo "[$(date '+%F %T')] $*" >> "$LOG"; }

problems=()

# ── دیسک ──────────────────────────────────────────────
USED=$(df / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
AVAIL=$(df -h / | awk 'NR==2 {print $4}')
if [ "${USED:-0}" -ge 80 ]; then
  log "disk high (${USED}%, free ${AVAIL}) - cleaning rebuildable artifacts"
  journalctl --vacuum-size=200M >/dev/null 2>&1
  apt-get clean >/dev/null 2>&1

  # بیلدهای خراب/پشتیبانِ بیلد: از کد گیت کاملاً بازسازی‌شدنی‌اند.
  find "$APP_DIR" -maxdepth 1 -type d -name '.next-broken-*' -mmin +180 -exec rm -rf {} + 2>/dev/null
  find "$APP_DIR" -maxdepth 1 -type d -name '.next.bak-*' -mtime +14 -exec rm -rf {} + 2>/dev/null
  # از پوشه‌های بیلدِ قدیمی فقط node_modules و .next را برمی‌داریم؛ کدشان می‌ماند.
  for d in /home/ubuntu/build-*; do
    [ -d "$d" ] || continue
    [ "$(stat -c %Y "$d" 2>/dev/null || echo 0)" -lt "$(( $(date +%s) - 14*86400 ))" ] || continue
    case "$d" in /home/ubuntu/build-*) rm -rf "$d/node_modules" "$d/.next" 2>/dev/null ;; esac
  done
  find /tmp -maxdepth 1 -type f -atime +7 -delete 2>/dev/null

  NEW=$(df / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
  log "disk after cleanup: ${NEW}%"
  problems+=("دیسک ${NEW}٪ پر است (${AVAIL} آزاد)")
elif [ "${USED:-0}" -ge 70 ]; then
  log "disk warning (${USED}%, free ${AVAIL})"
  problems+=("دیسک به ${USED}٪ رسیده (${AVAIL} آزاد) — پاک‌سازی لازم است")
fi

# ── حافظه ─────────────────────────────────────────────
MEM_AVAIL=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
SWAP_FREE=$(awk '/SwapFree/ {print int($2/1024)}' /proc/meminfo)
if [ "${MEM_AVAIL:-9999}" -lt 250 ] && [ "${SWAP_FREE:-0}" -lt 300 ]; then
  problems+=("حافظهٔ آزاد کم است: ${MEM_AVAIL} مگابایت (swap آزاد ${SWAP_FREE} مگابایت)")
fi

# ── پشتیبان دیتابیس ───────────────────────────────────
LATEST=$(ls -1t "$BACKUP_DIR"/bardasht-*.sql.gz 2>/dev/null | head -1)
if [ -z "$LATEST" ]; then
  problems+=("هیچ پشتیبان دیتابیسی پیدا نشد")
else
  AGE_H=$(( ( $(date +%s) - $(stat -c %Y "$LATEST") ) / 3600 ))
  SIZE=$(stat -c %s "$LATEST")
  if [ "$AGE_H" -ge 30 ]; then
    problems+=("آخرین پشتیبان دیتابیس ${AGE_H} ساعت پیش است")
  fi
  if [ "$SIZE" -lt 500000 ]; then
    problems+=("آخرین پشتیبان دیتابیس غیرعادی کوچک است ($(du -h "$LATEST" | cut -f1))")
  fi
  log "backup: $(basename "$LATEST") age=${AGE_H}h size=$(du -h "$LATEST" | cut -f1)"
fi

# ── پشتیبان فایل‌های آپلودی (هفتگی) ───────────────────
LATEST_FILES=$(ls -1t /home/ubuntu/file-backups/uploads-*.tar.gz 2>/dev/null | head -1)
if [ -z "$LATEST_FILES" ]; then
  problems+=("پشتیبان فایل‌های آپلودی وجود ندارد")
else
  FAGE_D=$(( ( $(date +%s) - $(stat -c %Y "$LATEST_FILES") ) / 86400 ))
  # هفتگی است؛ تا ۱۰ روز طبیعی است.
  if [ "$FAGE_D" -ge 10 ]; then
    problems+=("آخرین پشتیبان فایل‌ها ${FAGE_D} روز پیش است")
  fi
  log "file backup: $(basename "$LATEST_FILES") age=${FAGE_D}d"
fi

# ── گواهی SSL ─────────────────────────────────────────
# اعتبار گواهی از مسیر محلی (127.0.0.1) خوانده می‌شود، نه از اینترنت. اگر مسیر
# ورودی از بیرون قطع باشد، خواندن از دامنه شکست می‌خورد و پیام گمراه‌کنندهٔ
# «خطای SSL» می‌داد، در حالی که گواهی سالم بود (۲۰۲۶-۱۲-۱۳). قطعی مسیر ورودی
# کار site-guard است که هر ۲ دقیقه از گره‌های بیرونی می‌سنجد.
CERT_END=$(echo | openssl s_client -servername "$DOMAIN" -connect "127.0.0.1:443" 2>/dev/null \
  | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "$CERT_END" ]; then
  END_TS=$(date -d "$CERT_END" +%s 2>/dev/null || echo 0)
  DAYS=$(( (END_TS - $(date +%s)) / 86400 ))
  log "cert expires in ${DAYS}d"
  if [ "$DAYS" -lt 14 ]; then
    problems+=("گواهی SSL تا ${DAYS} روز دیگر منقضی می‌شود")
  fi
else
  problems+=("خواندن گواهی SSL از مسیر محلی ممکن نشد؛ nginx یا گواهی را بررسی کنید")
fi

# ── پایداری سرویس ─────────────────────────────────────
# دیتابیس: اپ با دیتابیس خاموش هم صفحهٔ اصلی را ۲۰۰ می‌دهد، پس باید جدا سنجیده شود.
if ! pg_isready -q -h 127.0.0.1 -p 5432 2>/dev/null; then
  problems+=("دیتابیس پاسخ نمی‌دهد؛ ورود، پنل و فرم‌ها از کار می‌افتند")
fi
# یونیت‌هایی که به خاطر تنظیم نامعتبر اصلاً بالا نمی‌آیند (bad-setting).
BAD_UNITS=$(systemctl list-units --state=bad --no-pager --plain 2>/dev/null | grep -cE "postgres|nginx|bardasht")
if [ "${BAD_UNITS:-0}" -gt 0 ]; then
  problems+=("یونیت(های) با تنظیم نامعتبر: $(systemctl list-units --state=bad --no-pager --plain 2>/dev/null | grep -E 'postgres|nginx|bardasht' | awk '{print $2}' | tr '\n' ' ')")
fi

STARTS=$(journalctl -u bardasht-nextjs --since "24 hours ago" --no-pager 2>/dev/null | grep -c "Started Bardasht Next.js website")
if [ "${STARTS:-0}" -ge 4 ]; then
  problems+=("سرویس سایت در ۲۴ ساعت گذشته ${STARTS} بار ری‌استارت شده")
fi
FAILED=$(systemctl --failed --no-pager --plain 2>/dev/null | grep -cE "bardasht|nginx|postgres")
if [ "${FAILED:-0}" -gt 0 ]; then
  problems+=("سرویس(های) حیاتی در حالت failed: $(systemctl --failed --no-pager --plain 2>/dev/null | grep -E 'bardasht|nginx|postgres' | awk '{print $1}' | tr '\n' ' ')")
fi

# ── گزارش ─────────────────────────────────────────────
if [ ${#problems[@]} -gt 0 ]; then
  MSG="⚠️ گزارش سلامت سرور برداشت:"
  for p in "${problems[@]}"; do MSG="$MSG
• $p"; done
  log "PROBLEM: ${problems[*]}"
  # هر مشکل حداکثر یک‌بار در روز اعلام می‌شود تا پیام تکراری نرود.
  SIG=$(printf '%s' "${problems[*]}" | md5sum | cut -d' ' -f1)
  TODAY=$(date +%F)
  if [ "$(cat "$STATE" 2>/dev/null)" != "$SIG:$TODAY" ]; then
    notify "$MSG"
    echo "$SIG:$TODAY" > "$STATE"
  fi
else
  log "OK disk=${USED}% mem_avail=${MEM_AVAIL}MB"
fi

# لاگ خودش را کوتاه نگه می‌دارد
if [ -f "$LOG" ] && [ "$(wc -l < "$LOG")" -gt 800 ]; then
  tail -n 400 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi
