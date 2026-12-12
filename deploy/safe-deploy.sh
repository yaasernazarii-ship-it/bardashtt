#!/usr/bin/env bash
# انتشار بدون اخلال (bardasht-nextjs)
# ---------------------------------------------------------------
# چرا این اسکریپت؟ `next build` مستقیم روی .next می‌نویسد و اگر هنگام بیلد
# سایت در حال سرو باشد، در ۲ تا ۳ دقیقهٔ بیلد صفحه‌ها ممکن است خطای ۵۰۰ بدهند
# یا فایل‌های نیمه‌کاره سرو شوند. اینجا بیلد در پوشهٔ جدا (.next-build) انجام
# می‌شود، سایت در تمام مدت بیلد از نسخهٔ قبلی سرو می‌شود، و در پایان فقط یک
# جابه‌جایی + ری‌استارت چندثانیه‌ای لازم است. اگر بیلد شکست بخورد، هیچ تغییری
# روی نسخهٔ زنده اعمال نمی‌شود.
#
# استفاده:
#   sudo -u ubuntu bash deploy/safe-deploy.sh            # بیلد و انتشار
#   sudo -u ubuntu bash deploy/safe-deploy.sh --no-build # فقط جابه‌جایی بیلد آمادهٔ .next-build
#   sudo -u ubuntu bash deploy/safe-deploy.sh --migrate  # قبل از بیلد prisma db push هم بزند
#
# بازگشت به نسخهٔ قبلی در صورت خطای سلامت به‌صورت خودکار انجام می‌شود؛
# نسخهٔ قبلی در .next-prev-<timestamp> نگه داشته می‌شود.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/bardasht-nextjs}"
SERVICE="${SERVICE:-bardasht-nextjs}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/}"
BUILD_DIR=".next-build"
TS="$(date +%Y%m%d-%H%M%S)"

DO_BUILD=1
DO_MIGRATE=0
for arg in "$@"; do
  case "$arg" in
    --no-build) DO_BUILD=0 ;;
    --migrate) DO_MIGRATE=1 ;;
    *) echo "آرگومان ناشناخته: $arg"; exit 2 ;;
  esac
done

cd "$APP_DIR"
log() { echo "[$(date '+%H:%M:%S')] $*"; }

health_ok() {
  for _ in $(seq 1 30); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL" || true)"
    if [ "$code" = "200" ]; then return 0; fi
    sleep 1
  done
  return 1
}

if [ "$DO_MIGRATE" = "1" ]; then
  log "اعمال تغییرات دیتابیس (prisma db push)…"
  npx prisma db push --skip-generate
  npx prisma generate
fi

if [ "$DO_BUILD" = "1" ]; then
  log "بیلد در $BUILD_DIR (سایت همچنان از نسخهٔ فعلی سرو می‌شود)…"
  rm -rf "$BUILD_DIR"
  if ! NEXT_DIST_DIR="$BUILD_DIR" npx next build; then
    log "بیلد شکست خورد؛ نسخهٔ زنده دست‌نخورده ماند."
    rm -rf "$BUILD_DIR"
    exit 1
  fi
fi

if [ ! -f "$BUILD_DIR/BUILD_ID" ]; then
  log "خروجی بیلد ($BUILD_DIR) پیدا نشد."
  exit 1
fi

PREV=".next-prev-$TS"
PREV=".next-prev-$TS"
SWAPPING=0

# اگر جابه‌جایی به هر دلیلی (قطعی ssh، Ctrl-C، خطای دیسک) نیمه‌کاره بماند و
# .next وجود نداشته باشد، پیش از خروج نسخهٔ قبلی برگردانده می‌شود تا سایت
# هرگز بدون خروجی بیلد نماند.
on_exit() {
  local rc=$?
  trap - EXIT
  if [ "$SWAPPING" = "1" ] && [ ! -d .next ]; then
    log "جابه‌جایی نیمه‌کاره ماند؛ بازگردانی نسخهٔ قبلی…"
    if [ -d "$PREV" ]; then mv "$PREV" .next; fi
    sudo systemctl start "$SERVICE" || true
  fi
  # نگهبان سایت باید در هر حالتی دوباره روشن شود.
  if [ "$GUARD_WAS_ACTIVE" = "1" ]; then
    sudo systemctl start "$GUARD_TIMER" || true
  fi
  exit "$rc"
}
trap on_exit EXIT

# نگهبان سایت هر دو دقیقه سلامت اپ را چک می‌کند و اگر پایین باشد ری‌استارتش
# می‌کند. در بازهٔ کوتاه توقف برای جابه‌جایی همین کار، توقف را لغو می‌کند و
# انتشار را نیمه‌کاره می‌گذارد؛ پس تا پایان جابه‌جایی موقتاً خاموش می‌شود.
GUARD_TIMER="${GUARD_TIMER:-site-guard.timer}"
GUARD_WAS_ACTIVE=0
if systemctl is-active --quiet "$GUARD_TIMER"; then
  GUARD_WAS_ACTIVE=1
  sudo systemctl stop "$GUARD_TIMER" || true
fi

log "توقف کوتاه سرویس برای جابه‌جایی…"
# اگر سرویس در بازهٔ کوتاه پایین نیامد، اجباری بسته می‌شود تا سایت معطل نماند
# و انتشار نیمه‌کاره نماند. زمان انتظار کوتاه است چون این توقف، قطعیِ سایت است.
if ! timeout 30 sudo systemctl stop "$SERVICE"; then
  log "توقف عادی طول کشید؛ بستن اجباری…"
  sudo systemctl kill -s SIGKILL "$SERVICE" 2>/dev/null || true
  timeout 15 sudo systemctl stop "$SERVICE" 2>/dev/null || true
fi
SWAPPING=1
if [ -d .next ]; then mv .next "$PREV"; fi
mv "$BUILD_DIR" .next
SWAPPING=0
sudo systemctl start "$SERVICE"

if health_ok; then
  if [ "$GUARD_WAS_ACTIVE" = "1" ]; then sudo systemctl start "$GUARD_TIMER" || true; fi
  log "انتشار انجام شد (نسخهٔ قبلی: $PREV)."
  # فقط دو نسخهٔ قبلی را نگه می‌داریم تا دیسک پر نشود.
  ls -1dt .next-prev-* 2>/dev/null | tail -n +3 | xargs -r rm -rf
  exit 0
fi

log "سلامت سایت تأیید نشد؛ بازگشت به نسخهٔ قبلی…"
timeout 30 sudo systemctl stop "$SERVICE" || sudo systemctl kill -s SIGKILL "$SERVICE" 2>/dev/null || true
mv .next ".next-broken-$TS"
if [ -d "$PREV" ]; then mv "$PREV" .next; fi
sudo systemctl start "$SERVICE"
if health_ok; then
  log "بازگشت انجام شد؛ نسخهٔ قبلی سرو می‌شود. بیلد خراب: .next-broken-$TS"
else
  log "هشدار: سایت پس از بازگشت هم پاسخ ۲۰۰ نداد. بررسی دستی لازم است."
fi
exit 1
