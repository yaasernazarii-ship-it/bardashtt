# اتصال تلفنچی (تلفن گویا) به CRM و فرم‌ها

> وب‌هوک رویدادهای تماس تلفنچی تماس‌ها را در سایت ثبت می‌کند، هر شماره را با کاربر/ثبت‌نام/پاسخ فرم تطبیق می‌دهد و امکان تماس سریع (smartcall) و مدیریت توکن را در پنل مدیر می‌دهد.

## مدل داده (`prisma/schema.prisma`، مهاجرت‌های `20261226000000_telefonchy_calls` و `20261228000000_telefonchy_call_reports`)
- `TelefonchyCall`: `cuid` (یکتا، شناسهٔ تماس در تلفنچی)، `serviceId`, `direction` (`incoming|outgoing`)، `src`, `dest`, `customerPhone` (سمت مشتری: ورودی از `src`، خروجی از `dest` یا fallback به `src` اگر موبایل `09...` بود؛ قالب `09...`)، `trunkNumber`, `trunkName`, `status` (`ringing|hangup`), `occurredAt`, `firstEventAt`, `lastEventAt`, `hangupAt`, `eventsCount`, رابطهٔ `reports`. ایندکس: `[customerPhone, createdAt]`, `[createdAt]`, `[status, lastEventAt]`.
- `TelefonchyCallEvent`: هر رویداد خام وب‌هوک (بدون توکن) با `event`, `type`, `src`, `dest`, `occurredAt`, `payload` (Json) و `receivedAt`؛ حذف آبشاری با تماس.
- `TelefonchyCallReport`: گزارش کارشناس برای هر تماس (الزامی) با `callId` (آبشاری)، `kind` (`call` برای اولین گزارش، `followup` برای بعدی‌ها — خودکار در سرور)، `result` (`answered|no_answer|registered|not_interested`)، `note`, `nextFollowUpOn` (`YYYY-MM-DD` تهران)، `authorId`, `authorName`, `createdAt`, `updatedAt`. ایندکس `[callId, createdAt]` و `[nextFollowUpOn]`.
- `TelefonchyConfig` (رکورد تک‌تایی `id='default'`): `token` (اگر `TELEFONCHY_WEBSERVICE_TOKEN` نباشد)، `serviceId`, `exten` (داخلی پیش‌فرض تماس سریع)، `services` (فهرست کش‌شدهٔ سرویس‌ها/داخلی‌ها)، `updatedById/Name/At`.
- وضعیت تماس پایان‌یافته (`hangup`) با رویداد دیررس‌تر `ringing` برنمی‌گردد؛ رویداد تکراری دوباره شمرده نمی‌شود (`eventsCount`).

## وب‌هوک
- `nextjs/app/api/webhooks/telefonchy/route.js` — `GET` پاسخ سلامت (`{ok:true}`)، `POST` بدنه تا ۶۴KB JSON. توکن از `webservice_token` ریشهٔ JSON یا هدر گرفته و با `verifyWebhookToken` (مقایسهٔ `timingSafeEqual` با توکن env یا دیتابیس) بررسی می‌شود؛ نامعتبر ⇒ ۴۰۳. توکن ذخیره نمی‌شود. رویداد نامعتبر ⇒ ۴۰۰. آدرس عمومی: `https://www.bardashtt.com/api/webhooks/telefonchy`.
- تشخیص فیلدهای تلفنچی در `extractWebhookCall`؛ تاریخ‌ها به وقت تهران (`+03:30`) تفسیر و UTC ذخیره می‌شوند (`parseTelefonchyDate`).
- `recordCallEvent` تماس را با `cuid` می‌سازد/به‌روز می‌کند.

## تطبیق با CRM و فرم‌ها (`findPhoneMatches`)
- شماره‌ها یکدست (`normalizeCallPhone`؛ `+98`/`0098`/`98` → `09...`) و در `User.phone/contactPhone`، ثبت‌نام دوره (`enrollment.phone`) و پاسخ‌های فرم (JSON با LIKE روی رقم) جستجو می‌شوند؛ خروجی هر شماره: `{ users: [...], enrollments: [...], responses: [...] }` با جزئیات کاملِ پروفایل کاربر (نقش، شهر، شرکت، حوزهٔ فعالیت، عکس، کد ملی، تولد، جنسیت، فعال/بایگانی، تاریخ عضویت)، ثبت‌نام (دوره، وضعیت، تیپ بازیگری، تاریخ) و پاسخ فرم (عنوان، تاریخ، وضعیت پرداخت، فهرست فیلدهای برچسب/مقدار برای لینک مستقیم به پاسخ) به‌همراه `reports` هر پاسخ از `FormResponseCall` (جدیدترین اول، سقف ۳۰).

## APIهای مدیریتی (مجوز `calls`؛ مدیر/ادیتور یا همکار دارای این مجوز)
- `GET /api/admin/calls?q=&direction=&status=&reportState=&page=` — فهرست صفحه‌ای (۴۰تایی) با تطبیق شماره‌ها، `reports` (گزارش‌های تلفنچی)، `formReports` (گزارش‌های `FormResponseCall` پاسخ‌های فرمِ تطبیق‌یافته، فقط خواندنی)، `hasReport` و `reportSummary` (آخرین گزارش از مجموع هر دو) هر تماس، `unreportedTotal` (تعداد تماس‌های بدون هیچ‌یک از دو نوع گزارش) و فیلتر `reportState` (`none|reported`) که هر دو منبع را لحاظ می‌کند؛ `q` روی `cuid` و رقم شماره.
- `GET /api/admin/calls/[id]/reports` و `POST` همان مسیر — فهرست/ثبت گزارش تازه (`{ result, note, nextFollowUpOn }`)؛ نوع گزارش خودکار تعیین می‌شود (اولین = `call`، بعدی = `followup`)؛ پاسخ موفق `{ ok, report, summary }`.
- `PATCH /api/admin/calls/[id]/reports/[reportId]` و `DELETE` — ویرایش نتیجه/یادداشت/پیگیری و حذف گزارش؛ اعتبارسنجی با `sanitizeCallInput` از `lib/formCalls.js` (یادداشت یا پیگیری برای «صحبت شد»، بسته‌شدن پرونده برای «ثبت‌نام نهایی»/«منصرف شد»).
- `POST /api/admin/calls/config` — ذخیرهٔ توکن (فقط بعد از تأیید با `fetchTelefonchyServices`), `serviceId`, `exten`؛ گزارش در AuditLog با `telefonchy.config.save`. `GET` همین مسیر پیکربندی و فهرست سرویس‌ها را می‌دهد (توکن برنمی‌گردد).
- `POST /api/admin/calls/smartcall` — تماس سریع `{to, serviceId?, exten?}` با `requestTelefonchySmartCall` (اول داخلی زنگ می‌خورد، بعد مشتری)؛ گزارش `telefonchy.smartcall`.
- همه با `isManager`/مجوز `calls` و `force-dynamic`.

## رابط کاربری و دسترسی
- صفحهٔ `/dashboard/admin/calls` (`components/AdminCalls.js`, استایل‌های `.calls-*` در `globals.css`): وضعیت اتصال و آدرس وب‌هوک با دکمهٔ کپی، کادر توکن با دکمهٔ «بررسی توکن و ذخیره»، انتخاب سرویس/داخلی، فرم تماس سریع، فهرست تماس‌ها با جست‌وجو/فیلتر (جهت، وضعیت، گزارش‌دار/بدون گزارش)/به‌روزرسانی خودکار ۲۰ ثانیه‌ای.
- هر تماس کارت‌های کامل تطبیق (کاربر با همهٔ مشخصات و لینک صفحهٔ کاربران، ثبت‌نام دوره با وضعیت و لینک ثبت‌نام‌ها، پاسخ فرم با فیلدها و لینک مستقیم به پاسخ) را نشان می‌دهد.
- ثبت گزارش برای هر تماس الزامی است: تماس بدون گزارش با حاشیهٔ کهربایی، برچسب «ثبت گزارش الزامی است» و شمارندهٔ «بدون گزارش» مشخص می‌شود؛ فرم گزارش (نتیجه از `CALL_RESULTS`، یادداشت، پیگیری بعدی با `ShamsiDateField` و میان‌برها) برای تماس بدون گزارش باز است و برای تماس گزارش‌دار دکمهٔ «ثبت پیگیری» دارد. گزارش‌های ثبت‌شده در پاسخ فرمِ تطبیق‌یافته هم گزارش این تماس شمرده می‌شوند (برچسب «گزارش‌شده (n)» روی کارت پاسخ فرم و نمایش فقط‌خواندنی در خط زمانی با لینک «مشاهدهٔ پاسخ») تا تماسِ گزارش‌شده در CRM فرم دیگر «ثبت گزارش الزامی است» نگیرد. پیش‌نویس هر تماس در state جدا نگه داشته می‌شود تا به‌روزرسانی خودکار فهرست آن را پاک نکند. خط زمانی گزارش‌ها با ویرایش/حذف گزارش‌های تلفنچی و تاریخ شمسی نمایش داده می‌شود.
- کلید مجوز `calls` در `lib/staffPermissions.js` (گروه ارتباطات) و آیتم منو «تماس‌ها (تلفن گویا)» در `components/DashboardNav.js`؛ `ADMIN_SEGMENTS.calls = 'calls'`.
- متغیر اختیاری `TELEFONCHY_WEBSERVICE_TOKEN` در `nextjs/.env.example` (اگر خالی باشد توکن از دیتابیس خوانده می‌شود).

## منابع کد
- `nextjs/lib/telefonchy.js`
- `nextjs/lib/formCalls.js`
- `nextjs/app/api/webhooks/telefonchy/route.js`
- `nextjs/app/api/admin/calls/route.js`
- `nextjs/app/api/admin/calls/[id]/reports/route.js`
- `nextjs/app/api/admin/calls/[id]/reports/[reportId]/route.js`
- `nextjs/app/api/admin/calls/config/route.js`
- `nextjs/app/api/admin/calls/smartcall/route.js`
- `nextjs/app/dashboard/admin/calls/page.js`
- `nextjs/components/AdminCalls.js`
- `nextjs/prisma/schema.prisma` (`TelefonchyCall`, `TelefonchyCallEvent`, `TelefonchyCallReport`, `TelefonchyConfig`)
- `nextjs/prisma/migrations/20261226000000_telefonchy_calls/migration.sql`
- `nextjs/prisma/migrations/20261228000000_telefonchy_call_reports/migration.sql`
