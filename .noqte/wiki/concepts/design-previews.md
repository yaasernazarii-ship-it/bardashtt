# پیش‌نمایش‌های طراحی

> خروجی‌های HTML مستقلِ بازطراحی ظاهر که فقط برای تأیید کاربر در `outputs/` ساخته می‌شوند و تا تأیید صریح روی سرور مستقر نمی‌شوند.

## مسئولیت‌ها
- بازطراحی ظاهر بدون دست‌زدن به کد زندهٔ `nextjs/` و بدون deploy روی `root@94.101.187.37`.
- ارائهٔ پیش‌نمایش قابل‌مشاهده به کاربر از طریق فایل استاتیک در `outputs/` (بدون dev server یا مرورگر).

## قراردادها / Edge cases
- `outputs/home-redesign-preview.html` — بازطراحی صفحهٔ اصلی با رویکرد «کاغذ فیلم‌نامه» (پس‌زمینهٔ کاغذی گرم، جوهر، قرمز صحنه `#C22E25`) و متفاوت از تم تیرهٔ زنده و ماکاپ پیشین `home-mockup-preview.html`؛ تصاویر بهینه‌شده در `outputs/home-redesign-assets/` (`hero-stage.webp`, `workshop.webp`, `venue.webp`, `founder.webp`, `logo.webp`) از تصاویر موجود `outputs/assets/` و `public/` ساخته شده‌اند.
- یک فایل خودبسنده با CSS درون‌خطی، `dir="rtl"`، فونت Vazirmatn، `noindex`، نوار بالایی «پیش‌نمایش طراحی» و لینک‌های ناوبری/CTA به نشانی‌های مطلق `https://bardashtt.com/...`؛ menu موبایل فقط با `<details class="mnav">`.
- متن‌ها و داده‌های تماس از `nextjs/lib/siteContent.js`، مسیر پنج‌گانهٔ دوره‌ها از `nextjs/lib/courses.js` و برچسب‌های ناوبری از `nextjs/components/Nav.js` گرفته شده‌اند.
- تا زمانی که کاربر پیش‌نمایش را ندیده و صریحاً تأیید نکند، هیچ فایلی از `nextjs/` تغییر نمی‌کند و `deploy/safe-deploy.sh` اجرا نمی‌شود.

## وابستگی‌ها
- [[overview]] — صفحهٔ اصلی زندهٔ فعلی که این پیش‌نمایش جایگزین طراحی آن بعد از تأیید است.

## منابع کد
- `outputs/home-redesign-preview.html` — پیش‌نمایش کامل صفحهٔ اصلی
- `outputs/home-redesign-assets/` — دارایی‌های WebP بهینه‌شدهٔ پیش‌نمایش