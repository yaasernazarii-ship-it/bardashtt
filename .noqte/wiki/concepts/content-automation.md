# اتوماسیون محتوا

> Worker مستقل، محتوای RSS مجاز را به پیش‌نویس یا مطلب منتشرشدهٔ سایت تبدیل می‌کند.

## جریان‌ها
- `CONTENT_AI_MODE` در `content-worker/app/config.py` تعیین می‌کند کدام مسیر فعال باشد: `local` (پیش‌فرض) هیچ سرویس هوش مصنوعی‌ای صدا نمی‌زند و مطلب را از خودِ متن منبع با بازنویسی قاعده‌محور (`rewrite.py`) و ارجاع و پیوند منبع می‌سازد؛ `ai` مسیر بازنویسی با مدل زبانی (Graid A و fallback مستقیم GapGPT) را اجرا می‌کند. در حالت `local` کلید هوش مصنوعی اختیاری است و `USE_AI` برابر false است.
- Pipeline خبر فقط از feedهای پیکربندی‌شدهٔ خبرگزاری‌های مجاز می‌خواند، متن را با Attribution انتهایی تولید می‌کند و در `Post.section = news` ثبت می‌کند.
- `build_local_article` (حالت بدون هوش مصنوعی) کار را به `rewrite.build_local_article` می‌سپارد: عنوان از پسوند نام خبرگزاری و خط مکان/تاریخ (`تهران- ایرنا-`) یا پیشوند خبرگزاری پاک می‌شود؛ متن یکدست‌سازی نگارشی می‌شود (`normalize_persian`: نیم‌فاصله، «آن‌ها/می‌کند/کرده‌است»، «صرفاً/قطعاً/…»، فاصله‌گذاری نقطه و ویرگول و دونقطه، حذف نیم‌فاصلهٔ نادرست)؛ پاراگراف‌ها و جمله‌های تکراری یا نزدیک‌به‌تکراری (شباهت شینگل سه‌تایی) حذف می‌شوند و خطوط تیتر/مقدمهٔ کوتاه ادغام می‌شوند. فقط در بخش روایت (نه نقل‌قول‌های داخل «…» و نه جملهٔ بعد از «گفت:») فعل‌ها و پیوندواژه‌ها به‌شکل چرخشی متنوع می‌شوند (`_StyleState`) تا متن کپیِ عینِ منبع نباشد. ساختار بدنه: پاراگراف اول lead، بقیه زیر `## جزئیات خبر` تا سقف ۱۲۰۰۰ کاراکتر، و انتها جملهٔ «به گزارش خانواده برداشت، به نقل از …» و خط «پیوند منبع: …». `meta_title` حداکثر ۴۰ کاراکتر (با کوتاه‌سازی هوشمند و «…»)، `meta_description` در بازهٔ ۸۰ تا ۲۰۰، `excerpt` خلاصهٔ کوتاه و اسلاگ `slugify(title)` حداکثر ۱۰۰ کاراکتر با پسوند ۸ رقم هش منبع. `faq=[]` و `tags=[]` می‌ماند و `validate_generated` در این حالت FAQ خالی را هم می‌پذیرد؛ صفحهٔ خبر FAQ را فقط وقتی غیرخالی باشد رندر می‌کند.
- پیش از استخراج پاراگراف‌ها، عناصر حاشیه‌ای صفحهٔ خبر (اخبار مرتبط، برچسب، مسیر راهنما، اشتراک‌گذاری، نظرها، ناوبری) با `NOISE_SELECTORS` حذف می‌شوند تا متن آن‌ها وارد مطلب نشود.
- در حالت `local` خط مجله هم فعال است و مقالهٔ مجله در `worker.import_entry` با `fetch_article_blocks` (بلوک‌های `h2/h3/p/li` با حذف کادرهای حاشیه‌ای) و `build_local_blog_article` → `rewrite.build_local_blog_article` از منبع فارسی ساخته می‌شود: سرتیترها، فهرست‌ها و «پرسش‌های رایج» واقعی منبع حفظ می‌شوند (`faq` تا ۸ مورد، `BLOG_FAQ_MAX_ITEMS`)، دسته و برچسب از `CATEGORY_KEYWORDS`/`CATEGORY_FROM_SOURCE` تعیین می‌شود، متن انگلیسی رد می‌شود و سقف بدنه `BLOG_BODY_MAX_CHARS=15000` است. `is_article_url` برای مجله مسیرهای تک‌بخشی وردپرس (نه دسته/برچسب/صفحه‌ها) را هم می‌پذیرد.
- برای سهم خط مجله در صف: `BLOG_QUEUE_RESERVE_SLOTS` (۲ جای خالی) در صف خبر رزرو می‌شود، `BLOG_MAX_ITEMS_PER_RUN` (۱) سقف مقاله در هر اجراست و زمان‌بند یک کارگر ترتیبی دارد. خط مجله اگر `BLOG_SOURCES` تنظیم باشد یا `BLOG_EVERGREEN_ENABLED` (پیش‌فرض true) فعال باشد در هر دو حالت `local` و `ai` زمان‌بندی می‌شود.
- مقاله‌های آمادهٔ مجله (`content-worker/app/blog_seed/`، `EVERGREEN_ARTICLES`) یک مقالهٔ همیشگی برای هر ۲۰ دستهٔ [[entities/post]] دارند (بازیگری، آموزش بازیگری، تست بازیگری، کارگردانی، فیلمنامه‌نویسی، سینما، روان‌شناسی، خانواده، اعتمادبه‌نفس، عزت نفس، هوش هیجانی، کودک، نوجوان، موفقیت، شخصیت‌شناسی، زبان بدن، ارتباط مؤثر، فن بیان، توسعه فردی، پروژه‌های فرهنگی). هر مقاله با `build_evergreen_blog_article` به همان قرارداد مقالهٔ مجله (بدنهٔ ساخت‌یافته با `##`/`###`/`•`، FAQ، متا، برچسب) تبدیل و از همان `validate_generated` و `store_post` می‌گذرد؛ `cover=None` است و `sourceName` برابر «مجله برداشت» و نشانی مرجع `https://bardashtt.ir/blog/category/<دسته>`؛ یکتاسازی با `evergreen_digest(slug)` که هش `evergreen:<slug>` است. دسته‌های دارای مقالهٔ تحریریه با `sourceName='مجله برداشت'` یک بار منتشر می‌شوند (`blog_evergreen_candidates`، `import_evergreen`).
- `run_blog_pipeline` در `main.py` خط مجلهٔ جداگانه است: با `blog_coverage` زمان آخرین انتشار هر دسته و هر منبع را می‌گیرد، `blog_evergreen_candidates` و `BLOG_SOURCES` را در یک نوبت ادغام می‌کند و هر بار موردی را که در دسته یا منبعش قدیمی‌تر است (یا هنوز مطلبی ندارد) اول پردازش می‌کند تا همهٔ ۲۰ دسته و همهٔ منابع به چرخش برسند؛ سقف هر اجرا `BLOG_MAX_ITEMS_PER_RUN` و محدود به جای خالی صف است؛ `source.category` (دستهٔ پیشنهادی) و `source.path_prefixes` (مسیرهای چندبخشی مقاله) در `Source` اضافه شده‌اند و `detect_category`/`build_local_blog_article` پارامتر `category_hint` می‌گیرند.
- Worker ابتدا متن و منبع تأییدشده را به سرویس داخلی Graid A می‌فرستد. adapter خروجی مقاله را به قرارداد `Post` (body، excerpt، metaTitle، FAQ سه‌تایی و در مجله category/tags) تبدیل می‌کند؛ در دسترس‌نبودن یا نامعتبر‌بودن پاسخ سرویس، ربات را متوقف نمی‌کند و تولید مستقیم قبلی به‌عنوان fallback اجرا می‌شود.
- Pipeline مجله از feedهای خارجی پیکربندی‌شده می‌خواند، دسته را به یکی از کلیدهای [[entities/post]] نگاشت می‌کند و در `Post.section = blog` ثبت می‌کند.
- هر ورودی با SHA-256 نشانی منبع در `ContentAutomationItem` یکتا می‌شود؛ ورودیِ ناموفق برای تلاش بعدی آزاد است. `url_digests` هم هش نشانیِ درصدگشایی‌شده و هم هش قدیمیِ نشانی خام را برمی‌گرداند تا درصدگذاری متفاوتِ یک نشانی خبر تکراری نشود و ردیف‌های قبلی پایگاه داده همچنان شناسایی شوند.
- اتمام اعتبار سرویس هوش مصنوعی (پاسخ ۴۰۱/۴۰۲/۴۰۳ با نشانهٔ اعتبار) `AiQuotaError` می‌سازد: همان مقاله «ناموفق» ثبت می‌شود، کل منبع رها می‌شود و دور بعدی Pipeline زودتر از موعد اجرا نمی‌شود. هشدار بله حداکثر هر ۶ ساعت یک بار می‌رود و زمان آخرین هشدار در `/run/bardasht-content-worker.alert` می‌ماند تا ری‌استارت آن را تکرار نکند. لاگ httpx در سطح WARNING است تا توکن ربات در آدرس API بله داخل لاگ سرویس ننشیند.
- `AUTO_PUBLISH=true` مطلب‌ها را با `publishAt` صف‌بندی‌شده و فاصلهٔ ۶۰ دقیقه‌ای منتشر می‌کند؛ تا رسیدن زمان هر مطلب، مسیر عمومی آن ۴۰۴ می‌ماند.
- `PUBLISH_BACKLOG_HOURS` (پیش‌فرض ۲۴، صفر = بی‌سقف) سقف افق صف انتشار است: `free_publish_slots` ظرفیت خالی را حساب می‌کند و `run_pipeline` آن را به‌صورت پویا بین منابع باقی‌مانده تقسیم می‌کند؛ با پر شدن صف، `PublishBacklogFull` پردازش را بدون خطا متوقف می‌کند تا انبار مطالب بی‌حد رشد نکند. ستون `Post.publishAt` بدون منطقهٔ زمانی و UTC است؛ `as_utc`/`to_db_utc` تبدیل‌ها را یکدست می‌کنند. اگر خطای دیتابیس تراکنش را باطل کند، `record_failure` اول rollback می‌کند.
- Promptهای خبر و مجله بازنویسی تحلیلی، خلاصهٔ سریع، نکتهٔ کاربردی خانه برداشت، H2/H3، FAQ سه‌تایی، متا title/description، اسلاگ و Alt تصویر را الزامی می‌کنند. `meta_title` حداکثر ۴۰ و `meta_description` در بازهٔ ۸۰ تا ۲۰۰ کاراکتر پذیرفته می‌شود؛ Alt خالی با متن پیش‌فرض سراسری جایگزین می‌شود. Schema صفحهٔ منتشرشده برای خبر `NewsArticle` و برای مجله `Article` به همراه `FAQPage` است.

## مرزها
- Worker به‌صورت سرویس systemd (`bardasht-content-worker.service`، کاربر `ubuntu`، `/var/www/bardasht-content-worker`) اجرا می‌شود؛ تنها اتصال آن PostgreSQL محلی و پوشهٔ uploads سایت است.
- URL منبع و تصویر فقط پس از تطبیق با `allowed_hosts` هر feed دریافت می‌شود. URL مقاله نیز به مسیرهای مقالهٔ همان ناشر محدود است تا پیوندهای ناوبری یا دسته‌بندی وارد صف نشوند. تصویر به WebP در رسانهٔ سایت ذخیره می‌شود.
- کلید GapGPT، URL دیتابیس، feedها و proxy فقط از `.env` خوانده می‌شوند و در مخزن ثبت نمی‌شوند. پارامتر Prismaِ `schema` پیش از اتصال Worker حذف می‌شود تا URL مشترک سایت با درایور PostgreSQL پایتون سازگار بماند.
- سرویس داخلی Graid A برای اجرا به `GAPGPT_API_KEY` نیاز دارد و روی سرور با یونیت `bardasht-content-article-api.service` (کاربر `ubuntu`، `EnvironmentFile=/var/www/bardasht-nextjs/.env`، uvicorn روی `127.0.0.1:8031`، `Restart=always`، `MemoryMax=400M`) اجرا می‌شود. اگر پاسخ آن خطا یا ۵۰۲ باشد، Worker بدون توقف مسیر fallback خود را ادامه می‌دهد.

## منابع کد
- `content-worker/app/config.py:37` — سازگارسازی URL دیتابیسِ مشترک با Worker
- `content-worker/app/config.py:53` — `CONTENT_AI_MODE`/`USE_AI` و `PUBLISH_BACKLOG_HOURS`
- `content-worker/app/main.py:63` — `run_pipeline`، تقسیم پویای ظرفیت صف بین منابع و توقف روی اتمام اعتبار/پر بودن صف
- `content-worker/app/main.py:115` — `run_blog_pipeline` (نوبت‌دهی مقاله‌های آماده و منابع بر اساس کهنگی دسته/منبع)
- `content-worker/app/main.py:219` — زمان‌بندی Pipelineها؛ خط مجله در هر دو حالت `local`/`ai`، با یک کارگر ترتیبی و سهم صف رزروشده. هر دو کار `misfire_grace_time` دارند (خبر ۱۵ دقیقه، مجله ۶ ساعت) و اجرای مجله ۵ دقیقه بعد از استارت شروع می‌شود تا با اجرای هم‌زمان خط خبر برخورد نکند؛ بدون این، APScheduler با مهلت پیش‌فرض یک‌ثانیه‌ای اجرای مجله را «missed» و بی‌صدا حذف می‌کرد
- `content-worker/app/worker.py:138` — `EVERGREEN_SOURCE_NAME`/`evergreen_digest`/`build_evergreen_blog_article` (مقاله‌های آمادهٔ مجله)
- `content-worker/app/worker.py:321` — `blog_coverage`/`blog_evergreen_candidates`/`import_evergreen`/`store_post`
- `content-worker/app/blog_seed/` — ۲۰ مقالهٔ آماده، یکی برای هر دستهٔ مجله
- `content-worker/app/config.py:91` — `BLOG_EVERGREEN_ENABLED`؛ `Source.category` و `Source.path_prefixes` در `config.py:18`
- `content-worker/app/worker.py:27` — `NOISE_SELECTORS` (حذف کادرهای حاشیه‌ای پیش از استخراج متن)
- `content-worker/app/worker.py:299` / `:334` — `_fetch_html` و `fetch_article_blocks` (استخراج ساخت‌یافته برای مقالهٔ مجله)
- `content-worker/app/worker.py:74` — `url_digests` (یکتاسازی نشانی با درصدگشایی و هش قدیمی)
- `content-worker/app/worker.py:88` — `build_local_article` (فراخوانی `rewrite.build_local_article`)
- `content-worker/app/rewrite.py:128` — `normalize_persian` (یکدست‌سازی نگارشی فارسی)
- `content-worker/app/rewrite.py:228` — `_dedupe_paragraphs`/`_dedupe_sentences` (حذف پاراگراف و جملهٔ تکراری)
- `content-worker/app/rewrite.py:442` — `_StyleState` (تنوع چرخشی فعل و پیوندواژه فقط در روایت)
- `content-worker/app/rewrite.py:656` — `clean_title` (پاک‌سازی عنوان و خط مکان/تاریخ)
- `content-worker/app/rewrite.py:710` — `build_local_article` (ساخت عنوان، متا، خلاصه، اسلاگ و بدنه)
- `content-worker/app/rewrite.py:972` — `build_local_blog_article` (مقالهٔ مجلهٔ محلی با سرتیتر، فهرست و FAQ واقعی منبع)
- `content-worker/app/config.py:70` — `BLOG_QUEUE_RESERVE_SLOTS` / `BLOG_MAX_ITEMS_PER_RUN`
- `content-worker/app/prompts.py:17` — `CATEGORY_KEYWORDS` / `CATEGORY_FROM_SOURCE` (دسته‌بندی مقالهٔ مجلهٔ محلی)
- `content-worker/app/worker.py:209` — `free_publish_slots`/`queued_publish_end` (سقف صف) و `import_entry` (شاخهٔ `USE_AI`)
- `content-article-api/app/main.py:1` — API داخلی تولید مقالهٔ ساختاریافته و اعتبارسنجی پاسخ
- `content-worker/app/prompts.py:18` — Promptهای مستقیمِ fallback خبر و مقاله
- `nextjs/prisma/schema.prisma:514` — مدل رهگیری اتوماسیون
- `nextjs/prisma/migrations/20261010150000_content_automation/migration.sql:1` — جدول یکتاسازی ورودی
