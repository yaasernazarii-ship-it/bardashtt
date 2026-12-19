# اعلان‌های بله

> ربات `@bardashtt_bot` دو مقصد جدا دارد: چت خصوصی برای گزارش‌های عملیاتی، و کانال عمومی فقط برای خبر.

## مقصدها
- `BALE_CHAT_ID` — چت خصوصی گزارش‌های داخلی: ثبت‌نام دوره و درخواست حساب (PDF/عکس)، پاسخ فرم‌ها، چت پشتیبانی، فرم همکاری سینمای پارس، پرداخت و رزرو، و آرشیو درخواست‌های ردشده. این پیام‌ها اطلاعات شخصی دارند و هرگز به کانال نمی‌روند.
- `BALE_CHANNEL_ID` — کانال عمومی `@bardasht_family`. فقط عنوان، خلاصه و پیوند خبر.

## انتشار خبر در کانال‌ها (بله، ایتا، روبیکا)
- `nextjs/lib/newsAnnouncer.js` هستهٔ انتشار است: برای هر کانال، خبرهای `section='news'` و منتشرشده‌ای را که فیلد وضعیت همان کانال خالی است انتخاب و **با عکس کاور و متن کامل** (`title` + `body` با تیترهای `##`/`###` به `▍` و مارک‌داون پاک‌شده + پیوند) می‌فرستد.
- `nextjs/lib/channels/media.js` کاور را از `uploads/` (برای `/media/*`) یا `public/` می‌خواند، یا از URL دانلود می‌کند، و با `sharp` به jpg (حداکثر ۱۶۰۰px) تبدیل می‌کند؛ اگر عکس ارسال نشد، خبر بدون کاور می‌رود تا انتشار از دست نرود.
- سقف کپشن هر کانال (`captionLimit`: بله ۴۰۰۰، ایتا و روبیکا ۱۰۰۰): متن بلندتر => عکس با تیتر و سپس متن کامل در پیام جداگانه. وضعیت هر کانال جدا در `Post.baleAnnouncedAt` / `eitaaAnnouncedAt` / `rubikaAnnouncedAt` ثبت می‌شود؛ پس شکست یک پیام‌رسان باعث پیام تکراری در بقیه نمی‌شود.
- کانال فقط وقتی فعال است که توکن و شناسه‌اش در `.env` باشد (`BALE_BOT_TOKEN`+`BALE_CHANNEL_ID`، `EITAA_BOT_TOKEN`+`EITAA_CHAT_ID`، `RUBIKA_BOT_TOKEN`+`RUBIKA_CHAT_ID`). کانال تنظیم‌نشده در گزارش با `skipped: not-configured` می‌آید و بقیه بی‌وقفه کار می‌کنند.
- `nextjs/lib/channels/eitaa.js` — `POST https://eitaayar.ir/api/app/sendMessage` با `{token, chat_id, text}`؛ موفقیت = `ok:true`.
- `nextjs/lib/channels/rubika.js` — `POST https://botapi.rubika.ir/v3/{token}/sendMessage` با `{chat_id, text}`؛ موفقیت = `status:"OK"`.
- `nextjs/lib/baleChannelNews.js` فقط re-export برای سازگاری مسیر و زمان‌بند قدیمی است.
- **انتشار بی‌درنگ**: هنگام ثبت/ویرایش/انتشار خبر از پنل مدیریت (`POST /api/admin/posts`, `PATCH /api/admin/posts/[id]`) تابع `announcePost(id)` صدا زده می‌شود و خبر همان لحظه در همهٔ کانال‌ها می‌رود (بدون انتظار برای تایمر). خبر قبلاً ارسال‌شده دوباره نمی‌رود.
- **دکمهٔ دستی**: در فهرست مطالب پنل (`components/AdminPosts.js`) برای بخش اخبار دکمهٔ «ارسال در کانال‌ها» هست → `POST /api/admin/posts/[id]/announce` با `{force:true}` دوباره می‌فرستد.
- زمان‌بند `announce-news.timer` هر ۳۰ ثانیه `POST /api/internal/announce-news` را با `CRON_SECRET` صدا می‌زند؛ پوشش‌دهندهٔ خبرهای زمان‌بندی‌شده و خبرهای ساخته‌شده توسط content-worker (که مستقیم در دیتابیس INSERT می‌کند). `POST ?post=<id>&force=1` یک خبر مشخص را بی‌درنگ می‌فرستد. مطلب زمان‌بندی‌شده رویداد انتشار ندارد و فقط با گذشت `publishAt` عمومی می‌شود؛ همین زمان‌بند آن را پوشش می‌دهد. `GET` همان مسیر فهرست کانال‌های فعال را می‌دهد.
- محافظ «کانال تازه»: اگر هیچ خبری برای یک کانال علامت نخورده باشد، اولین اجرا گذشته را `NOW()` می‌کند تا اتصال تازهٔ ایتا/روبیکا ۶۰+ خبر قدیمی را یک‌جا سیل نکند.
- خبرهای قدیمی هنگام راه‌اندازی با `baleAnnouncedAt = NOW()` پر شدند تا اجرای اول کانال را سیل نکند.
- شکست ارسال (مثلاً ادمین‌نبودن ربات) ثبت نمی‌شود و در اجرای بعدی دوباره تلاش می‌شود؛ همچنین یک هشدار خصوصی در بله برای مدیر می‌رود.
- ارسال آزمایشی (`announceOne`) هم پس از موفقیت فیلد وضعیت کانال را پر می‌کند تا تایمر همان خبر را دوباره نفرستد.

## کانال‌های فعال
- **بله**: `@bardasht_family` — ربات `@bardashtt_bot`، ادمین با `can_post_messages`.
- **روبیکا**: کانال «خانواده برداشت»، `RUBIKA_CHAT_ID=c0ELpkF069259aafd7e85a8c6485c21b` — ربات `@bardashttbot` (`bot_id b0BWif0b…`)، ادمین با `SendMessages`. شناسه از `getUpdates` (رویداد `BotJoined`/`BotPermissionsChanged`) و با `getChat` تأیید شد.
- **ایتا**: کانال `bardashtcinema` (eitaa.com/bardashtcinema) با شناسهٔ عددی واقعی `11315464`، `EITAA_CHAT_ID=11315464`. توکن از نوع پنل ایتایار است (با شکل `bot544010:...`) و پیام‌ها با حساب کابری پنل ارسال می‌شوند (`getMe` → `is_bot:false`). ارسال کاور+متن و متن ۳.۵هزار کاراکتری تأیید شد. **API حذف پیام ایتایار (`deleteMessage`) با توکن پنل کار نمی‌کند** (`message_id not found`).

## وابستگی بیرونی
- ربات باید در کانال ادمین باشد؛ در غیر این صورت بله `Forbidden: permission_denied` می‌دهد. این قطع دسترسی از ۲۰۲۶-۱۲-۰۲ تا ۲۰۲۶-۱۲-۰۵ طول کشید و با ادمین‌کردن دوبارهٔ `@bardashtt_bot` در کانال رفع شد (`getChatMember` → `status: administrator`, `can_post_messages: true`). ارسال عکس + کپشن ۳۵۴۴ کاراکتری در کانال تست و سپس پیام تست حذف شد.
- تولید خودکار خبر به `content-worker` و اعتبار سرویس هوش مصنوعی وابسته است؛ با موجودی صفر، هر درخواست ۴۰۳ می‌گیرد و هیچ خبری ساخته نمی‌شود.

## منابع کد
- `nextjs/lib/bale.js` — `sendMessage`، `sendDocument`، `sendToChannel`، `sendPhotoToChannel`
- `nextjs/lib/newsAnnouncer.js` — همهٔ کانال‌ها، انتخاب خبرهای ارسال‌نشده، ثبت زمان، هشدار و محافظ کانال تازه
- `nextjs/lib/channels/{eitaa,rubika}.js` — آداپتور پیام‌رسان‌ها. ایتا دو مسیر دارد (`/api/app/*` و `/api/{token}/*`) و چون توکن پنل هم دونقطه دارد، مسیر پنل اول امتحان می‌شود و در صورت `token invalid` به مسیر برنامه برمی‌گردد.
- `nextjs/app/api/internal/announce-news/route.js` — مسیر محافظت‌شده با راز مشترک (POST انتشار، GET وضعیت)
- `nextjs/deploy/announce-news.{service,timer}` — زمان‌بند ۳۰ ثانیه‌ای
- `content-worker/deploy/bardasht-content-worker.service` — اجرای worker با venv به‌جای داکر

