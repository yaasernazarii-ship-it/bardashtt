# کافه‌کتاب برداشت — اپ مستقل زیر مسیر /cafe

این همان کد سایت کافه است که به‌جای دامنهٔ `cafebardashtt.ir`، روی همان سرور و دامنهٔ
`bardashtt.com` زیر مسیر `/cafe` اجرا می‌شود. کد و استایل‌ها دست‌نخورده‌اند؛ فقط مسیرها
زیر `/cafe` برده شده‌اند تا با سایت اصلی تداخل نکنند.

## تغییرهایی که نسبت به نسخهٔ قبلی داده شده

| مورد | تغییر |
|---|---|
| `next.config.mjs` | `basePath: '/cafe'` — همهٔ مسیرها، لینک‌ها، `next/image` و فایل‌های `public` خودکار زیر `/cafe` می‌روند |
| `metadataBase`، `sitemap`، `robots` | دامنه از `cafebardashtt.ir` به `www.bardashtt.com/cafe` تغییر کرد |
| فراخوانی‌های `fetch('/api/...')` | به `/cafe/api/...` تغییر کردند، چون `fetch` از `basePath` پیروی نمی‌کند |
| `<a href="/culture">` و `<img src="/images/...">` | به مسیر `/cafe/...` تغییر کردند (لینک و تصویر خام از `basePath` پیروی نمی‌کنند) |
| `url('/fonts/amiri-bold.ttf')` در CSS | به `/cafe/fonts/...` تغییر کرد |
| مسیر آپلود پنل | فایل‌ها در `/cafe/uploads/...` سرو می‌شوند |
| `public/sw.js` | به دامنهٔ `/cafe` محدود شد و دیگر API و پنل را کش نمی‌کند |

## اجرا روی سرور

- مسیر: `/var/www/bardasht-cafe`
- سرویس: `bardasht-cafe.service` روی `127.0.0.1:3001`
- nginx: `location = /cafe` و `location ^~ /cafe/` به پورت ۳۰۰۱ پروکسی می‌شوند
- دادهٔ پنل: `data/store.json`، `data/reflections.json`، `data/customer-club.json`،
  `data/memories.json` و عکس‌های `data/memory-photos/` — همه روی همین سرور
- رمز پنل: فایل `/etc/bardasht-cafe.env` (کلید `ADMIN_PASSWORD`)
- پنل: `https://www.bardashtt.com/cafe/admin/login`

## به‌روزرسانی

```bash
cd /var/www/bardasht-cafe
npm run build
systemctl restart bardasht-cafe
```
