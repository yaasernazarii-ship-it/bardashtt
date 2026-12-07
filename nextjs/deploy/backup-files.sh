#!/usr/bin/env bash
# پشتیبان هفتگی فایل‌های آپلودی کاربران (عکس پوستر فرم‌ها، رزومه، کتاب‌ها).
# پشتیبان دیتابیس این‌ها را ندارد؛ اسنپ‌شات سرور پوشش می‌دهد، ولی اگر روزی
# فایلی اشتباهی حذف یا بازنویسی شود، اسنپ‌شات کمک چندانی نمی‌کند. این نسخهٔ
# مستقل و کم‌حجم همان شکاف را می‌بندد.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/bardasht-nextjs}"
OUT_DIR="${OUT_DIR:-/home/ubuntu/file-backups}"
KEEP=4

mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$OUT_DIR/uploads-$STAMP.tar.gz"

# فایل‌های موقت و نیمه‌کاره را کنار می‌گذاریم.
tar -czf "$FILE.tmp" -C "$APP_DIR" \
  --exclude='uploads/tmp' --exclude='uploads/*.tmp' --exclude='uploads/.cache' \
  uploads 2>/dev/null || tar -czf "$FILE.tmp" -C "$APP_DIR" uploads

gzip -t "$FILE.tmp"
mv "$FILE.tmp" "$FILE"

# فقط آخرین نسخه‌ها نگه داشته می‌شوند.
ls -1t "$OUT_DIR"/uploads-*.tar.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f
find "$OUT_DIR" -name 'uploads-*.tar.gz.tmp' -mmin +120 -delete 2>/dev/null || true

echo "$(date -Is) OK  $FILE  ($(du -h "$FILE" | cut -f1))  |  $(tar -tzf "$FILE" | wc -l) entries  |  نسخه‌ها: $(ls -1 "$OUT_DIR"/uploads-*.tar.gz | wc -l)"
