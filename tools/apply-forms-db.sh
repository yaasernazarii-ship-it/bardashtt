#!/bin/bash
set -e
cd /var/www/bardasht-nextjs

# Prisma آدرس را با پارامترهای اضافه (schema, pool) می‌دهد که psql نمی‌پذیرد.
DB=$(grep '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//')

echo "== اجرای SQL =="
psql "$DB" -v ON_ERROR_STOP=1 -f /tmp/forms-safe.sql

echo "== بررسی جدول‌ها =="
cat > /tmp/verify.sql <<'SQL'
\echo 'Form:'
select count(*) from "Form";
\echo 'FormResponse:'
select count(*) from "FormResponse";
SQL
psql "$DB" -f /tmp/verify.sql
