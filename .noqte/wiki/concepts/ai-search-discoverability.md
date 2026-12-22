# قابلیت‌کشف AI Search

> قراردادهای Crawl، دادهٔ ساخت‌یافته و صفحه‌های مرجع برای نمایش قابل‌اتکای سایت در موتورهای جست‌وجو و AI.

## اجزا
- `robots.txt` خزش عمومی را مجاز می‌کند و ربات‌ها را در دو گروه جدا می‌آورد: `AI_SEARCH_BOTS` (OAI-SearchBot، ChatGPT-User، Claude-SearchBot، Claude-User، PerplexityBot، Perplexity-User، DuckAssistBot، YouBot، Bingbot، BingPreview، Applebot، Amazonbot، Meta-ExternalFetcher، MistralAI-User) و `AI_TRAINING_BOTS` (GPTBot، ClaudeBot، anthropic-ai، Google-Extended، Applebot-Extended، CCBot، meta-externalagent، cohere-ai، Bytespider، Diffbot، Timpibot). تفکیک عمدی است تا اگر روزی آموزش مدل محدود شد، فقط گروه دوم عوض شود؛ از ۲۰۲۶-۱۲-۲۰ گروه دوم `Disallow: /` است (گروه جست‌وجو دست‌نخورده) و nginx هم همان UAهای آموزش را با ۴۰۳ رد می‌کند — [[security-hardening]]. از دور دوم (۲۰۲۶-۱۲-۲۰) `Amazonbot` (Alexa) مثل `Applebot` (Siri) به گروه جست‌وجو/دستیار منتقل شد و `Meta-ExternalFetcher` و `MistralAI-User` (واکشی زنده به‌درخواست کاربر) اضافه شدند؛ در nginx هم ردیف «مجاز صریح» اول map آمده تا این‌ها هرگز زیر الگوی آموزش نیفتند. Host بدون پروتکل `www.bardashtt.com` و sitemap آن `https://www.bardashtt.com/sitemap.xml` است.
- همهٔ canonicalهای تولیدشده به دامنهٔ واحد `https://www.bardashtt.com` و مسیر خود صفحه اشاره می‌کنند؛ nginx همهٔ نسخه‌های HTTP، apex و دامنه‌های ثانویه را با ۳۰۱ مستقیم به همین دامنه می‌فرستد.
- `sitemap.xml` صفحه‌های عمومی و صفحه‌های مرجع برند، بنیان‌گذار، متد، کتاب و پروژه‌ها را منتشر می‌کند.
- اسکریپت Microsoft Clarity با شناسهٔ `yvrnu6oby8` در `<head>` لِی‌اوت ریشه بارگذاری می‌شود تا رفتار کاربر در همهٔ صفحه‌ها ثبت شود.
- دادهٔ JSON-LD سراسری مجموعه را به‌صورت `EducationalOrganization` با نام حقوقی، نام جایگزین، راه ارتباطی، شعبه‌ها، محل تأسیس، بنیان‌گذار و شبکه‌های رسمی مشخص می‌کند؛ به‌علاوهٔ `foundingDate: 2018`، `knowsLanguage: fa-IR` و `hasOfferCatalog` با پنج قلم (دورهٔ حضوری رایگان، دورهٔ غیرحضوری رایگان، مسیر رشد هنرجو، بانک بازیگران، صدور و استعلام گواهی‌نامه).
- Metadata سراسری برای صفحه‌های ثابت توضیح پیش‌فرض «آموزشگاه بازیگری برداشت - خانه هنر، سینما و تولید فیلم در تهران و ساری.» دارد؛ قالب‌های مطلب و دورهٔ داینامیک ابتدا از متا، خلاصه یا ابتدای متن برای توضیح استفاده می‌کنند. titleهای داینامیک حداکثر ۶۰ کاراکتر و با پسوند ` | برداشت` هستند و تصویر شاخص از Alt اختصاصی یا پیش‌فرض سراسری استفاده می‌کند.
- FAQ هویتی صفحهٔ نخست، پاسخ‌های قابل‌خواندن و Schema از نوع `FAQPage` را برای رابطهٔ برند، آموزش رایگان، شعبه‌ها و متد آموزشی منتشر می‌کند.
- صفحه‌های `/khane-bardasht`، `/yaser-nazari`، `/metod-panj-soal`، `/ketab-panj-soal` و `/projects` پاسخ‌های مرجع و لینک‌های درون‌سایتی برای Entityهای کلیدی‌اند.

## قراردادها / Edge cases
- هر مسیر تک‌سطحی ناشناخته باید ۴۰۴ واقعی برگرداند؛ نباید به داشبورد هدایت شود.
- Schema کتاب، شخص و سازمان فقط شامل داده‌های منتشرشده و قابل اثبات سایت باشد.
- `خانه برداشت` و `خانواده برداشت` نام‌های جایگزین برند هستند؛ `آموزشگاه آزاد سینمایی تک برداشت` نام آموزشی مجموعه است.

## منابع کد
- `nextjs/app/robots.js:12` — مجوز صریح OAI-SearchBot و Host/Sitemap متعارف
- `nextjs/lib/siteUrl.js:1` — دامنهٔ ثابت canonical برای متادیتا، Schema و sitemap
- `nextjs/app/news/[slug]/page.js:19` و `nextjs/app/blog/[slug]/page.js:13` — canonical خودارجاع مطالب داینامیک
- `nextjs/app/sitemap.js:14` — URLهای مرجع در sitemap
- `nextjs/app/layout.js:63` — بارگذاری سراسری Microsoft Clarity
- `nextjs/app/layout.js:76` — JSON-LD سازمان، شعبه‌ها و بنیان‌گذار
- `nextjs/app/page.js:7` و `nextjs/components/IdentityFaq.js:1` — FAQ هویتی و JSON-LD آن
- `nextjs/lib/seoFields.js:9` — پیش‌فرض عنوان و توضیح صفحهٔ نخست
- `nextjs/lib/seo.js:5` — کوتاه‌سازی عنوان و fallback توضیح صفحه‌های داینامیک
- `nextjs/app/blog/[slug]/page.js:13` و `nextjs/app/news/[slug]/page.js:19` — متادیتا و Alt تصویر شاخص مطالب
- `nextjs/app/[groupLink]/route.js:43` — پاسخ ۴۰۴ برای مسیر ناشناخته
- `nextjs/app/yaser-nazari/page.js:13` — Person JSON-LD

## بازبینی ۲۰۲۶-۱۲-۰۷ (سئو + GEO)
- **رفع‌شده — H1 خالی صفحهٔ اصلی:** مقدار `home.hero.title` و `home.hero.eyebrow` در پنل خالی ذخیره شده بود و `loadContent` مقدار خالی را بر پیش‌فرض مقدم می‌داشت؛ نتیجه یک `<h1>` خالی بود. در `app/page.js` fallback اضافه شد و مقدار خالی در دیتابیس با default ықنویسی شد.
- **رفع‌شده — نبود og:image در مقالهٔ ثابت مجله:** صفحهٔ `/blog/amoozesh-bazigari-raygan-shoroe` تصویر پیش‌نمایش نداشت؛ حالا `og:image` و `twitter:image` با imgg.png و `modifiedTime` دارد.
- **رفع‌شده — نبود دادهٔ ساخت‌یافتهٔ دورهٔ آنلاین:** `courseJsonLd` در `lib/seo.js` اضافه شد (Course + Offer با قیمت ریالی + CourseInstance آنلاین + provider) و در `/online-learning/[slug]` تزریق شد؛ og:image هم در نبود کاور به imgg.png برمی‌گردد و twitter card دارد.
- **رفع‌شده — متادیتای خبر:** `article:modified_time`، `og:image:alt` و `twitter:image` به صفحهٔ خبر اضافه شد.
- **رفع‌شده — سازمان:** `address` سطح سازمان (تهران، میدان فاطمی) و `sameAs` ایتا اضافه شد.
- **رفع‌شده — llms.txt قدیمی:** `public/llms.txt` نسخهٔ ثابت قدیمی را به همه می‌داد و مسیر `app/[groupLink]/route.js` را سایه می‌انداخت؛ هم‌تراز شد. `llms-full.txt` تازه با راهنمای کامل (هویت، شعب، تماس، متد، راهنمای استناد) در همان مسیر ساخته شد.
- سالم بررسی شد: robots.txt، sitemap (۱۲۰ آدرس با lastmod)، canonical در همهٔ صفحه‌ها، redirect یک‌مرحله‌ای HTTP/apex، alt تصاویر، JSON-LD معتبر، FAQPage، BreadcrumbList، Person، NewsArticle و FAQ.
- باقی‌ماندهٔ اختیاری: نبود عکس کاور در چند مقالهٔ مجله (og به imgg.png برمی‌گردد)، و یکسان‌بودن تاریخ lastmod در sitemap.

## راهنمای دستیارهای هوش مصنوعی (بازبینی ۲۰۲۶-۱۲-۱۱)

- `lib/llms.js` تنها منبع ساخت `llms.txt` و `llms-full.txt` است (`buildLlmsTxt` و `buildLlmsFullTxt`). محتوا از رجیستری محتوا (`loadContent`) و دیتابیس (`Course`) خوانده می‌شود، پس تغییر در پنل به راهنما هم می‌رسد. کش یک ساعته دارد تا هر درخواست خزنده به دیتابیس فشار نیاورد.
- `app/llms.txt/route.js` و `app/[groupLink]/route.js` هر دو از همین منبع استفاده می‌کنند؛ پیش‌تر هر کدام ثابت هاردکد جدا داشتند و از سایت عقب می‌افتادند.
- `public/llms.txt` (فایل ثابت) حذف شد: مسیر کد را سایه می‌انداخت و متن قدیمی را سرو می‌کرد. اگر دوباره چنین فایلی اضافه شود، همین اتفاق تکرار می‌شود.
- **رفع‌شده ۲۰۲۶-۱۲-۱۶ — ۴۰۴ همهٔ دامنه‌ها روی `/llms.txt`:** کانفیگ nginx روی سرور هنوز `location = /llms.txt` را با `alias` به همان `public/llms.txt` حذف‌شده می‌فرستاد و پاسخ ۴۰۴ می‌داد. حالا این location با `proxy_pass http://127.0.0.1:3000` به مسیر داینامیک Next.js وصل است و هر سه دامنه (www.bardashtt.com، bardashtt.ir، www.bardashtt.ir) پاسخ ۲۰۰ با `text/plain` می‌دهند. اگر کانفیگ nginx بازنویسی شد، این location باید پروکسی بماند، نه alias.
- `app/ai.json/route.js` همان حقایق را به شکل JSON ساخت‌یافته می‌دهد (سازمان، شعبه‌ها، بنیان‌گذار، `keyPages`، `offers`، `onlineCourses`، `growthPath` با ده مهارت، `faq`، `citation`). عمداً زیر `/api/` نیست چون آن مسیر در robots مسدود است و خزنده‌ها نمی‌دیدند.
- `llms-full.txt` بخش‌های هویت، شعب، تماس، مسیر آموزش (از `about.path.items`)، مسیر رشد هنرجو با ده محور ارزیابی، متد و آثار، دوره‌های غیرحضوری (از دیتابیس)، خدمات سینمایی، پرسش‌های متداول (از `home.faq.items` و `faq.g1..g3.items`) و راهنمای استناد را دارد.
- اصل حاکم بر `lib/llms.js`: هیچ ادعای تازه‌ای ساخته نمی‌شود؛ فقط چیزی نوشته می‌شود که از محتوای منتشرشده یا رکوردهای دیتابیس می‌آید. ادعای بی‌پشتوانه توسط مدل‌ها بازتولید می‌شود.
- اگر جدول `Course` خالی باشد، فایل صادقانه می‌گوید دوره‌های آنلاین از صفحهٔ یادگیری آنلاین قابل مشاهده‌اند؛ فهرست ساختگی ساخته نمی‌شود.

## منابع کد (تکمیل ۲۰۲۶-۱۲-۱۱)
- `nextjs/lib/llms.js:1` — سازندهٔ مشترک llms.txt و llms-full.txt
- `nextjs/app/llms.txt/route.js:1` — مسیر کوتاه
- `nextjs/app/[groupLink]/route.js:8` — مسیر llms-full و ارجاع به همان سازنده
- `nextjs/app/ai.json/route.js:1` — حقایق ساخت‌یافته به JSON
- `nextjs/app/robots.js:1` — دو گروه ربات هوش مصنوعی
- `nextjs/app/layout.js:76` — سازمان با `hasOfferCatalog` و `foundingDate`

## هدایت مقاله‌های مجله به دوره‌ها و ثبت‌نام (۲۰۲۶-۱۲-۲۲)

- **CTA پایان مقاله:** `components/PostCta.js` کارت `.cta-card.post-cta` را با دو لینک داخلی `/courses` («مشاهدهٔ دوره‌های بازیگری») و `/register` («ثبت‌نام رایگان») رندر می‌کند. این کامپوننت در پایان `app/blog/[slug]/page.js` (پس از FAQ) و در مقالهٔ ثابت `/blog/amoozesh-bazigari-raygan-shoroe` قرار دارد؛ چون در صفحه رندر می‌شود نه در `body` ذخیره‌شده، همهٔ مقاله‌های مجله (قدیمی و تازه) را یک‌جا پوشش می‌دهد.
- **Schema و بردکرامب مقالهٔ مجله:** در `app/blog/[slug]/page.js` به JSON-LD مقاله `inLanguage: 'fa-IR'`، `isPartOf` (Blog «مجله برداشت» با نشانی `/blog`)، `articleSection` (برچسب دسته یا «مجله برداشت») و `keywords` (همان `tags`) اضافه شد. بردکرامب JSON-LD و بردکرامب قابل‌دیدن هر دو لینک دسته `/blog/category/<category>` را دارند (وقتی `Post.category` پر باشد).
- **ai.json و llms:** هر عضو `articles` در `app/ai.json/route.js` حالا `related` با دو پیوند `/courses` و `/register` دارد؛ یک خط `citation` در `ai.json` و یک خط توضیحی در بخش مقالات `llms.txt` و `llms-full.txt` (`lib/llms.js`) این هدایت را برای مدل‌ها روشن می‌کند.
- اعتبارسنجی روی سرور (۲۰۲۶-۱۲-۲۲): صفحهٔ مقالهٔ مجله هر دو لینک `/courses` و `/register` را در HTML دارد، JSON-LD شامل `articleSection`/`isPartOf` است، `/ai.json` برای هر ۱۰ مقالهٔ `related` را برمی‌گرداند.

## دور دوم GEO (۲۰۲۶-۱۲-۱۱)
- **مقالات مجله به راهنماها اضافه شد:** `blogRows()` در `lib/llms.js` و بلوک `articles` در `app/ai.json/route.js` فهرست ۴۰ مقالهٔ منتشرشده را با عنوان و خلاصه می‌دهند. این مهم‌ترین قطعه بود: بدون آن، دستیاری که «چطور بازیگر شوم؟» را می‌پرسید نمی‌دانست مقاله‌ای با همین عنوان روی سایت هست.
- **پاک‌سازی عنوان:** `cleanTitle()` پسوند «| برداشت» را که از پنل آمده بود حذف می‌کند؛ و آدرس‌ها با `postUrl()` خوانا ساخته می‌شوند (بدون `encodeURIComponent`) چون همهٔ اسلاگ‌ها فقط حرف و خط تیره دارند و مسیر بدون کدگذاری هم ۲۰۰ می‌دهد.
- **دادهٔ ساختاریافتهٔ صفحه‌های بی‌schema:**
  - `/blog` ← `CollectionPage` + `ItemList` با `numberOfItems` و `BreadcrumbList`.
  - `/about` ← `AboutPage` متصل به `#organization`؛ جایزه (`award`) و مجوز (`hasCredential`) از متن پنل خوانده می‌شوند تا ادعای کهنه نماند.
  - `/actors` ← `CollectionPage` عمداً **بدون نام تک‌تک بازیگران**: آن‌ها هنرجوی واقعی‌اند و فهرست‌کردن‌شان برای خزنده‌ها حریم خصوصی‌شان را بی‌دلیل در معرض دید می‌گذارد. فقط `numberOfItems` و معرفی مجموعه می‌آید.
- **توضیحات صفحه‌ها:** پنج توضیح پیش‌فرض در `lib/seoFields.js` از ۴۵ تا ۱۰۱ نویسه به ۱۳۸ تا ۱۶۱ نویسه رسید (blog، onlineLearning، courses، faq، register). چون هیچ‌کدام در پنل ذخیره نشده بودند، همین پیش‌فرض‌ها روی سایت دیده می‌شدند.
- **بازبینی نهایی:** ۲۳ بلوک JSON-LD روی هشت صفحهٔ کلیدی، همه معتبر؛ canonical و og:image روی همهٔ صفحه‌های سنجیده‌شده موجود؛ `/growth-path` در `sitemap.xml` هست.
