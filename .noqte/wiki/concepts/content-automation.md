# اتوماسیون محتوا

> Worker مستقل، محتوای RSS مجاز را به پیش‌نویس یا مطلب منتشرشدهٔ سایت تبدیل می‌کند.

## جریان‌ها
- Pipeline خبر فقط از feedهای پیکربندی‌شدهٔ خبرگزاری‌های مجاز می‌خواند، متن را با Attribution انتهایی تولید می‌کند و در `Post.section = news` ثبت می‌کند.
- Worker ابتدا متن و منبع تأییدشده را به سرویس داخلی Graid A می‌فرستد. adapter خروجی مقاله را به قرارداد `Post` (body، excerpt، metaTitle، FAQ سه‌تایی و در مجله category/tags) تبدیل می‌کند؛ در دسترس‌نبودن یا نامعتبر‌بودن پاسخ سرویس، ربات را متوقف نمی‌کند و تولید مستقیم قبلی به‌عنوان fallback اجرا می‌شود.
- Pipeline مجله از feedهای خارجی پیکربندی‌شده می‌خواند، دسته را به یکی از کلیدهای [[entities/post]] نگاشت می‌کند و در `Post.section = blog` ثبت می‌کند.
- هر ورودی با SHA-256 نشانی منبع در `ContentAutomationItem` یکتا می‌شود؛ ورودیِ ناموفق برای تلاش بعدی آزاد است.
- اتمام اعتبار سرویس هوش مصنوعی (پاسخ ۴۰۱/۴۰۲/۴۰۳ با نشانهٔ اعتبار) `AiQuotaError` می‌سازد: همان مقاله «ناموفق» ثبت می‌شود، کل منبع رها می‌شود و دور بعدی Pipeline زودتر از موعد اجرا نمی‌شود. هشدار بله حداکثر هر ۶ ساعت یک بار می‌رود و زمان آخرین هشدار در `/run/bardasht-content-worker.alert` می‌ماند تا ری‌استارت آن را تکرار نکند. لاگ httpx در سطح WARNING است تا توکن ربات در آدرس API بله داخل لاگ سرویس ننشیند.
- `AUTO_PUBLISH=true` مطلب‌ها را با `publishAt` صف‌بندی‌شده و فاصلهٔ ۶۰ دقیقه‌ای منتشر می‌کند؛ تا رسیدن زمان هر مطلب، مسیر عمومی آن ۴۰۴ می‌ماند.
- Promptهای خبر و مجله بازنویسی تحلیلی، خلاصهٔ سریع، نکتهٔ کاربردی خانه برداشت، H2/H3، FAQ سه‌تایی، متا title/description، اسلاگ و Alt تصویر را الزامی می‌کنند. `meta_title` حداکثر ۴۰ و `meta_description` در بازهٔ ۸۰ تا ۲۰۰ کاراکتر پذیرفته می‌شود؛ Alt خالی با متن پیش‌فرض سراسری جایگزین می‌شود. Schema صفحهٔ منتشرشده برای خبر `NewsArticle` و برای مجله `Article` به همراه `FAQPage` است.

## مرزها
- Worker به‌صورت Docker جدا اجرا می‌شود؛ تنها اتصال آن PostgreSQL و volume پوشهٔ uploads سایت است. چون PostgreSQL فقط روی localhost سرور گوش می‌دهد، Worker با شبکهٔ میزبان اجرا می‌شود تا همان اتصال محلی را استفاده کند.
- URL منبع و تصویر فقط پس از تطبیق با `allowed_hosts` هر feed دریافت می‌شود. URL مقاله نیز به مسیرهای مقالهٔ همان ناشر محدود است تا پیوندهای ناوبری یا دسته‌بندی وارد صف نشوند. تصویر به WebP در رسانهٔ سایت ذخیره می‌شود.
- کلید GapGPT، URL دیتابیس، feedها و proxy فقط از `.env` خوانده می‌شوند و در مخزن ثبت نمی‌شوند. پارامتر Prismaِ `schema` پیش از اتصال Worker حذف می‌شود تا URL مشترک سایت با درایور PostgreSQL پایتون سازگار بماند.
- سرویس داخلی Graid A برای اجرا به `GAPGPT_API_KEY` نیاز دارد و روی سرور با یونیت `bardasht-content-article-api.service` (کاربر `ubuntu`، `EnvironmentFile=/var/www/bardasht-nextjs/.env`، uvicorn روی `127.0.0.1:8031`، `Restart=always`، `MemoryMax=400M`) اجرا می‌شود. اگر پاسخ آن خطا یا ۵۰۲ باشد، Worker بدون توقف مسیر fallback خود را ادامه می‌دهد.

## منابع کد
- `content-worker/app/config.py:37` — سازگارسازی URL دیتابیسِ مشترک با Worker
- `content-worker/app/main.py:12` — زمان‌بندی Pipelineهای مستقل، توقف روی اتمام اعتبار و هشدار بله
- `content-worker/app/worker.py:96` — واکشی محدود، فراخوانی Graid A با fallback مستقیم، تبدیل خروجی و ذخیره
- `content-article-api/app/main.py:1` — API داخلی تولید مقالهٔ ساختاریافته و اعتبارسنجی پاسخ
- `content-worker/app/prompts.py:18` — Promptهای مستقیمِ fallback خبر و مقاله
- `nextjs/prisma/schema.prisma:514` — مدل رهگیری اتوماسیون
- `nextjs/prisma/migrations/20261010150000_content_automation/migration.sql:1` — جدول یکتاسازی ورودی
