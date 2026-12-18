# ویدئوهای آموزشی کوتاه

> ویدئوهای افقی کوتاه صفحهٔ «دوره‌های غیرحضوری» که هم در سایت نمایش داده می‌شوند و هم با یک آپلود به کانال‌های پیام‌رسان می‌روند. عنوان در سایت است؛ کپشن فقط در کانال.

## قاعدهٔ اصلی: عنوان عمومی، کپشن خصوصی
- `LearningVideo.title` تنها متنی است که در سایت دیده می‌شود.
- `LearningVideo.caption` فقط متن همراه ارسال به کانال است. هیچ کوئری عمومی آن را `select` نمی‌کند:
  - `components/LearningVideos.js` فهرست را از صفحه می‌گیرد؛ کوئری در `app/online-learning/page.js` است و `caption` در `select` نیست.
  - دادهٔ ساختاریافتهٔ `VideoObject` توضیحش را از عنوان می‌سازد، نه از کپشن.
- تست نگهبان: در HTML صفحهٔ `/online-learning` نباید متن کپشن پیدا شود (با یک رکورد آزمایشی بررسی و سپس پاک شد).

## جریان آپلود
- صفحهٔ پنل: `/dashboard/admin/learning-videos` ← `components/AdminLearningVideos.js`؛ منو زیر «هنرجویان و آموزش» و مجوز `learning-videos` در `lib/staffPermissions.js`.
- فرم: عنوان (الزامی)، کپشن (اختیاری؛ خالی = فقط سایت)، فایل، و تیک «همین حالا منتشر شود».
- ابعاد و مدت ویدئو در مرورگر با یک عنصر `<video>` خوانده می‌شود و همراه فرم می‌آید، چون سرور `ffprobe` ندارد. مقدارها اختیاری‌اند؛ نبودشان چیزی را نمی‌شکند.
- `POST /api/admin/learning-videos` فایل را در `uploads/lv-<timestamp>-<random>.<ext>` می‌نویسد (پسوند از `Content-Type`، نه از نام کاربر) و رکورد را می‌سازد.
- سقف: ۳۰ مگابایت و فقط `video/mp4`، `video/webm`، `video/quicktime`. سقف بدنهٔ درخواست در `next.config.js` ۳۶ مگابایت است؛ عمداً پایین‌تر نگه داشته شده تا خطا پیام روشن بدهد.
- فایل از مسیر عمومی `/media/<name>` سرو می‌شود (همان مسیر رسانه‌های سایت، با کش immutable چون نام فایل یکتاست).

## انتشار در کانال‌ها
- `lib/channelVideo.js` سه کانال را با فرستندهٔ ویدئو تعریف می‌کند: بله (`sendVideo` با multipart)، ایتا (`sendFile` با caption؛ نوع رسانه از پسوند)، روبیکا (`requestSendFile` با `type: 'Video'` سپس `sendFile`).
- هر کانال مستقل است: نبود توکن یک پیام‌رسان یا خطای آن، بقیه را متوقف نمی‌کند. نتیجهٔ هر کانال در `baleSentAt` / `eitaaSentAt` / `rubikaSentAt` و خطاها در `channelError` (JSON) ذخیره می‌شود.
- ایتا و روبیکا اگر فایل را نپذیرند، پیام متنی را می‌فرستند تا اطلاع‌رسانی از دست نرود.
- کپشن به ۱۰۰۰ نویسه کوتاه می‌شود (سقف محافظه‌کارانهٔ ایتا و روبیکا).
- `PATCH` با `{ resend: true }` فایل را از دیسک می‌خواند و دوباره به همهٔ کانال‌ها می‌فرستد؛ پنل قبل از آن تأیید می‌گیرد چون پیام تکراری در کانال می‌نشیند.

## نمایش در سایت
- `<LearningVideos videos heading />` ردیف افقی با اسکرول و `scroll-snap` می‌سازد؛ هر کارت قاب ثابت **۹:۱۶ عمودی** (`aspect-ratio: 9 / 16`، مثل ریلز) و زیرش فقط عنوان.
- ویدئو با `position: absolute; inset: 0` و `object-fit: cover` کادر را کامل پر می‌کند؛ با `contain` ویدئوی غیرِ هم‌نسبت حاشیهٔ مشکی می‌گرفت. بخش اضافه از لبه بریده می‌شود و رنگ پس‌زمینهٔ قاب `var(--surface)` است، نه مشکی.
- عرض ستون‌ها: دسکتاپ `minmax(170px, 230px)` و موبایل `minmax(150px, 52vw)`؛ پیش‌نمایش پنل هم نسبت ۹:۱۶ دارد تا با آنچه بازدیدکننده می‌بیند یکی باشد.
- ویدئوهای افقی ۱۶:۹ هم در همین قاب عمودی پر می‌شوند و دو طرفشان بریده می‌شود؛ برای نتیجهٔ درست، خود فایل باید عمودی باشد.
- اگر هیچ ویدئوی منتشرشده‌ای نباشد، کامپوننت `null` برمی‌گرداند و بخش کاملاً حذف می‌شود.
- عنوان بخش از کلید `online.shorts.heading` می‌آید (جدا از `online.videos.heading` که متعلق به بخش ویدئوهای آپارات است).

## سئو
- برای هر ویدئو یک `VideoObject` در `@graph`: `name`، `contentUrl`، `thumbnailUrl`، `uploadDate`، `duration` (ISO 8601 از ثانیه)، ابعاد و `publisher`.
- توضیح از عنوان ساخته می‌شود؛ کپشن هرگز وارد دادهٔ ساختاریافته نمی‌شود.
- بدون کاور، `hero-cinema-bg.jpg` به‌عنوان تصویر بندانگشتی معرفی می‌شود.

## پخش ویدئو در PWA و اندروید
- مسیر `app/media/[name]/route.js` از دیسک استریم می‌کند و درخواست Range را با `206` و `Content-Range` جواب می‌دهد؛ درخواست معمولی هم `Content-Length` و `Accept-Ranges: bytes` دارد و Range خارج از محدوده `416` می‌گیرد.
- چرا لازم بود: قبلاً کل فایل در حافظه خوانده و با `200` بدون `Content-Length` و بدون `Accept-Ranges` برگردانده می‌شد. کروم اندروید پیش از شروع پخش `<video>` درخواست Range می‌فرستد؛ بدون ۲۰۶ پخش‌کننده صفحهٔ سیاه می‌ماند، در حالی که مرورگر دسکتاپ با ۲۰۰ کنار می‌آمد.
- nginx در `location ^~ /media/` فقط پروکسی است و `proxy_http_version 1.1` دارد، پس هدر Range و پاسخ ۲۰۶ سالم عبور می‌کند (با curl از طریق https تأیید شد).
- نسخهٔ کش سرویس‌ورکر (`public/sw.js`، `CACHE`) با هر تغییر مهم بالا می‌رود تا نصب‌های موجود PWA کش قدیمی را رها کنند؛ الان `bardasht-pwa-v9`.
- سرویس‌ورکر `/media/` را intercept نمی‌کند (فقط `_next/static` و تصاویر)، پس ویدئو مستقیم از شبکه می‌آید و کش PWA در پخش دخالت ندارد.

## منابع کد
- `nextjs/prisma/schema.prisma:1265` — مدل `LearningVideo`
- `nextjs/lib/channelVideo.js:1` — فهرست کانال‌ها و انتشار مستقل هر کدام
- `nextjs/lib/bale.js` (`sendVideoToChannel`)، `nextjs/lib/channels/eitaa.js` (`sendEitaaVideo`)، `nextjs/lib/channels/rubika.js` (`sendRubikaVideo`)
- `nextjs/app/api/admin/learning-videos/route.js:1` — فهرست و آپلود
- `nextjs/app/api/admin/learning-videos/[id]/route.js:1` — ویرایش، ارسال دوباره و حذف
- `nextjs/components/AdminLearningVideos.js:1` — فرم و فهرست پنل
- `nextjs/components/LearningVideos.js:1` — ردیف افقی عمومی
- `nextjs/app/online-learning/page.js` — کوئری بدون کپشن و دادهٔ ساختاریافتهٔ ویدئو
