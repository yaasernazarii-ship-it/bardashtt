# سخت‌سازی امنیتی سرور و لبه

> لایه‌های دفاعی سایت برداشت (سرور 94.101.187.37) در برابر اسکن، جعل IP، حدس رمز و خزنده‌های آموزش مدل. بازبینی و اعمال: ۲۰۲۶-۱۲-۲۰.

## اجزا (اعمال‌شده روی سرور)
- **بسته‌بودن پورت ۳۰۰۰ از اینترنت:** دراپ‌این `/etc/systemd/system/bardasht-nextjs.service.d/bind-localhost.conf` دستور را `npm start -- -H 127.0.0.1` می‌کند؛ `ss` فقط `127.0.0.1:3000` را نشان می‌دهد و همهٔ ترافیک ناچار از nginx می‌گذرد. سرویس کافه از قبل روی `127.0.0.1:3001` بود.
- **فایروال:** `ufw` فعال است؛ ورودی پیش‌فرض deny و فقط 22/80/443 باز. fail2ban با jail مربوط به sshd فعال است (۵ تلاش در ۱۰ دقیقه، بن ۱ ساعته با افزایش تدریجی).
- **SSH:** دراپ‌این `/etc/ssh/sshd_config.d/00-security.conf` (قبل از بدنهٔ sshd_config خوانده می‌شود): `PermitRootLogin prohibit-password`، `PasswordAuthentication no`، `X11Forwarding no`، `AllowAgentForwarding no`، `MaxAuthTries 4`، `LoginGraceTime 30`. ورود فقط با کلید SSH است (root ۳ کلید، ubuntu ۱ کلید). کاربر postgres رمز قفل دارد.
- **جلوگیری از جعل IP:** در vhostهای `bardasht` (۹ جا) و `cinemak`، هدر `X-Forwarded-For` با `$remote_addr` پر می‌شود (نه `$proxy_add_x_forwarded_for`) تا هدر دستیِ مهاجم نتواند محدودیت‌های نرخ درون اپ را دور بزند. `real_ip` فقط برای رنج CDN در `conf.d/cdn-real-ip.conf` فعال است.
- **محدودیت نرخ لبه:** `conf.d/security.conf` با `map $uri $auth_limit_key` فقط مسیرهای `/api/(login|send-otp|verify-otp|signup)` را در zone `auth_limit` (۲۰ درخواست در دقیقه، `burst=10`) می‌شمارد و ۴۲۹ برمی‌گرداند؛ لایهٔ دوم کنار محدودیت درون اپ (قفل «نام کاربری» و «شماره»).
- **پنهان‌سازی فایل‌های نقطه‌دار:** `location ~ /\.(?!well-known(?:/|$))` پیش از location رجکس فایل‌های استاتیک، مسیرهایی مثل `/.env` و `/.git/config` را در nginx با ۴۰۴ رد می‌کند؛ `/.well-known/assetlinks.json` باز مانده.
- **سربرگ‌ها:** `server_tokens off` در `security.conf` (فقط `server: nginx`)؛ `proxy_hide_header X-Powered-By` در nginx و `poweredByHeader: false` در `next.config.js`.
- **مسدودسازی ربات‌های آموزش مدل AI:** `map $http_user_agent $blocked_ai_bot` در `security.conf` اول یک ردیف «مجاز صریح» (`0`) برای ربات‌های جست‌وجو/دستیار AI دارد (`OAI-SearchBot`، `ChatGPT-User`، `PerplexityBot`، `Perplexity-User`، `Claude-SearchBot`، `Claude-User`، `DuckAssistBot`، `YouBot`، `Amazonbot`، `Meta-ExternalFetcher`، `MistralAI-User`) و بعد فهرست آموزش GPTBot/ClaudeBot/anthropic-ai/CCBot/meta-externalagent/cohere-ai/Bytespider/Diffbot/Timpibot/AI2Bot/… را `1` می‌کند؛ چون map اولین تطبیق را برمی‌دارد، ربات‌های جست‌وجو حتی با گسترده‌ترشدن الگوی آموزش اشتباهی بسته نمی‌شوند. `if ($blocked_ai_bot)` سطح server بلوک www آن‌ها را با ۴۰۳ رد می‌کند. robots.txt هم همان تفکیک را دارد ([[ai-search-discoverability]]). تست زنده: ۱۱ UA جست‌وجو/دستیار ۲۰۰ و GPTBot/ClaudeBot/CCBot/meta-externalagent/cohere-ai ۴۰۳.
- **بستن نشت کد و پشتیبان‌ها:** در vhost www (قبل از location پسوندهای استاتیک) `location ~* \.(map|bak|old|orig|save|swp|swo|sql|sqlite|db|log|ini|env|dist|zip|tar|gz|tgz|rar)$` با ۴۰۴ رد می‌کند؛ در بلوک `^~ /_next/` (نسخهٔ بدون www) هم یک location تودرتوی `\.map$` گذاشته شد چون `^~` از رجکس‌های سطح server جلوتر است. در `next.config.js` هم `productionBrowserSourceMaps: false` صریح شد. تست زنده: `/_next/static/...js.map`، `/x.sql`، `/backup.zip` → ۴۰۴ و JS عادی → ۲۰۰.
- **فایل محیطی:** `/var/www/bardasht-content-worker/.env` از ۶۴۴ به ۶۰۰ تغییر کرد (مثل `.env` خود سایت).
- **پشتیبان کانفیگ‌های قبلی:** `/root/security-20261220/` (bardasht.site، cinemak.site، conf.d، sshd_config، دراپ‌این‌ها)؛ نسخهٔ دور دوم nginx در `/root/security-20261220b/` (security.conf و bardasht).

## قراردادها / Edge cases
- هر vhost یا location جدیدی که به `127.0.0.1:3000` (یا ۳۰۰۱) پروکسی می‌کند باید `proxy_set_header X-Forwarded-For $remote_addr;` داشته باشد، وگرنه جعل IP و دورزدن محدودیت نرخ برمی‌گردد.
- if سطح server فقط `return` دارد؛ منطق دیگر داخل location بماند. در بازنویسی vhost، `location ~ /\.(?!well-known)` باید قبل از رجکس فایل‌های استاتیک بیاید و `location = /llms.txt` باید پروکسی بماند.
- `limit_req` با `map` کلید خالی برای سایر مسیرها یعنی فقط همان چهار مسیر احراز هویت شمرده می‌شوند؛ درخواست‌های داخلی 127.0.0.1 (مثل announce-news) مستقیم به ۳۰۰۰ می‌روند و از nginx عبور نمی‌کنند.
- سرور ۱ vCPU/۱GB است؛ بیلد فقط روی سرور با `deploy/safe-deploy.sh` (بدون اخلال) انجام می‌شود؛ دراپ‌این bind-localhost بعد از ری‌استارت سرویس هم برقرار می‌ماند.

## نتیجهٔ بازبینی کد (۲۰۲۶-۱۲-۲۰)
- مسیرهای مدیریتی `/api/admin/*` گارد نقش دارند (`isManager`، `isPrimaryAdmin`، `canUsePermission`، `denyUnless`)؛ بدون نشست ۴۰۱ می‌دهند. مسیرهای داخلی `internal/sms-queue` و `internal/announce-news` با `timingSafeEqual` محافظت می‌شوند.
- مسیر رسانهٔ `/media/[name]` فقط نام فایل ساده را می‌پذیرد (جلوگیری از path traversal) و فرمت‌ها allowlist هستند؛ آپلودها فقط نوع‌های مجاز و سقف حجم دارند.
- در کد `eval`/`new Function`/`child_process`/`queryRawUnsafe` دیده نشد؛ `.env` و secret در گیت نیست و فایل‌های آپلودی/فایل‌های حساس از مسیر سایت قابل خواندن نبودند.
- robots.txt سه گروه دارد؛ `Disallow: /` برای گروه آموزش مدل، بقیه بدون تغییر.
- **رمز عبور فقط هش می‌شود (۲۰۲۶-۱۲-۲۰):** فیلد `User.passwordPlain` دیگر در هیچ مسیر API خوانده یا نوشته نمی‌شود (از selectهای `admin/users` و `admin/signups` حذف شد، در بازنشانی رمز هم `null` می‌شود و همهٔ مقادیر قدیمی دیتابیس با `UPDATE` صفر شد: `nonNullPlain=0`). رمزِ حسابِ تازه‌تأییدشده فقط در همان پاسخ `PATCH /api/admin/signups/[id]` یک‌بار برمی‌گردد و پنل آن را در یک کادر موقت نشان می‌دهد؛ بعد از آن فقط از راه «رمز جدید» در پنل کاربران بازیابی می‌شود. ستون در اسکیما فقط برای سازگاری مانده و همیشه `null` است.
- **گفت‌وگوی پشتیبانی با راز بازدیدکننده (۲۰۲۶-۱۲-۲۰):** `SupportConversation.visitorToken` (nullable، ۴۸ نیم‌بایت hex) هنگام ساخت گفت‌وگو تولید می‌شود؛ GET/POST با `conversationId` فقط وقتی پاسخ می‌دهند که توکن با `timingSafeEqual` بخواند، وگرنه ۴۰۴ (یکسان برای شناسهٔ ناموجود و توکن نادرست) یا ساخت گفت‌وگوی تازه. کلاینت توکن را در localStorage نگه می‌دارد؛ گفت‌وگوهای قدیمی بدون توکن یک‌بار با ارسال پیام بعدی به گفت‌وگوی تازه مهاجرت می‌کنند. GET محدودیت نرخ ۶۰۰ در ۱۰ دقیقه برای هر IP دارد.
- **بازبینی برگ‌های عمومی:** آپلود عمومی ثبت‌نام و فرم‌ها محدودیت نرخ و allowlist تصویر دارند؛ `private_uploads` از وب قابل خواندن نیست و مسیر مدیر `admin/private-files/[name]` فقط برای `isManager`.

## منابع کد
- `nextjs/app/robots.js:1` — تفکیک AI_SEARCH_BOTS و AI_TRAINING_BOTS (گروه آموزش `Disallow: /`)
- `nextjs/next.config.js:3` — `poweredByHeader: false` و هدرهای امنیتی سراسری
- `nextjs/lib/auth.js:64` — خواندن IP از اولین عضو X-Forwarded-For (فعلاً از nginx فقط `$remote_addr` می‌رسد)
- `nextjs/lib/rateLimit.js:1` — قفل مبتنی بر دیتابیس (RateLimitBucket) برای ورود/کد/فرم‌ها
- `nextjs/app/api/support-chat/route.js:1` — بررسی `visitorToken` با `timingSafeEqual` در GET/POST و محدودیت نرخ خواندن
- `nextjs/prisma/schema.prisma:481` — `SupportConversation.visitorToken` و `User.passwordPlain` (منسوخ، همیشه null)
- `nextjs/next.config.js:6` — `productionBrowserSourceMaps: false`
- `nextjs/app/api/admin/signups/[id]/route.js:78` — رمز فقط در پاسخ تأیید یک‌بار برمی‌گردد؛ ذخیره فقط هش
