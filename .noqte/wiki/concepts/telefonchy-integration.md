# اتصال تلفنچی (تلفن گویا) به CRM و فرم‌ها

> وب‌هوک رویدادهای تماس تلفنچی تماس‌ها را در سایت ثبت می‌کند، هر شماره را با کاربر/ثبت‌نام/پاسخ فرم تطبیق می‌دهد و امکان تماس سریع (smartcall) و مدیریت توکن را در پنل مدیر می‌دهد.

## مدل داده (`prisma/schema.prisma`، مهاجرت `20261226000000_telefonchy_calls`)
- `TelefonchyCall`: `cuid` (یکتا، شناسهٔ تماس در تلفنچی)، `serviceId`, `direction` (`incoming|outgoing`)، `src`, `dest`, `customerPhone` (سمت مشتری: ورودی از `src`، خروجی از `dest`، قالب `09...`)، `trunkNumber`, `trunkName`, `status` (`ringing|hangup`), `occurredAt`, `firstEventAt`, `lastEventAt`, `hangupAt`, `eventsCount`. ایندکس: `[customerPhone, createdAt]`, `[createdAt]`, `[status, lastEventAt]`.
- `TelefonchyCallEvent`: هر رویداد خام وب‌هوک (بدون توکن) با `event`, `type`, `src`, `dest`, `occurredAt`, `payload` (Json) و `receivedAt`؛ حذف آبشاری با تماس.
- `TelefonchyConfig` (رکورد تک‌تایی `id='default'`): `token` (اگر `TELEFONCHY_WEBSERVICE_TOKEN` نباشد)، `serviceId`, `exten` (داخلی پیش‌فرض تماس سریع)، `services` (فهرست کش‌شدهٔ سرویس‌ها/داخلی‌ها)، `updatedById/Name/At`.
- وضعیت تماس پایان‌یافته (`hangup`) با رویداد دیررس‌تر `ringing` برنمی‌گردد؛ رویداد تکراری دوباره شمرده نمی‌شود (`eventsCount`).

## وب‌هوک
- `nextjs/app/api/webhooks/telefonchy/route.js` — `GET` پاسخ سلامت (`{ok:true}`)، `POST` بدنه تا ۶۴KB JSON. توکن از `webservice_token` ریشهٔ JSON یا هدر گرفته و با `verifyWebhookToken` (مقایسهٔ `timingSafeEqual` با توکن env یا دیتابیس) بررسی می‌شود؛ نامعتبر ⇒ ۴۰۳. توکن ذخیره نمی‌شود. رویداد نامعتبر ⇒ ۴۰۰. آدرس عمومی: `https://www.bardashtt.com/api/webhooks/telefonchy`.
- تشخیص فیلدهای تلفنچی در `extractWebhookCall`؛ تاریخ‌ها به وقت تهران (`+03:30`) تفسیر و UTC ذخیره می‌شوند (`parseTelefonchyDate`).
- `recordCallEvent` تماس را با `cuid` می‌سازد/به‌روز می‌کند.

## تطبیق با CRM و فرم‌ها (`findPhoneMatches`)
- شماره‌ها یکدست (`normalizeCallPhone`؛ `+98`/`0098`/`98` → `09...`) و در `User.phone/contactPhone`، ثبت‌نام دوره (`enrollment.phone`) و پاسخ‌های فرم (JSON با LIKE روی رقم) جستجو می‌شوند؛ خروجی هر شماره: `user`, `enrollment`, `responses` (با `formId/formTitle/responseId` برای لینک مستقیم).

## APIهای مدیریتی (مجوز `calls`؛ مدیر/ادیتور یا همکار دارای این مجوز)
- `GET /api/admin/calls?q=&direction=&status=&page=` — فهرست صفحه‌ای (۴۰تایی) با تطبیق شماره‌ها؛ `q` روی `cuid` و رقم شماره.
- `POST /api/admin/calls/config` — ذخیرهٔ توکن (فقط بعد از تأیید با `fetchTelefonchyServices`), `serviceId`, `exten`؛ گزارش در AuditLog با `telefonchy.config.save`. `GET` همین مسیر پیکربندی و فهرست سرویس‌ها را می‌دهد (توکن برنمی‌گردد).
- `POST /api/admin/calls/smartcall` — تماس سریع `{to, serviceId?, exten?}` با `requestTelefonchySmartCall` (اول داخلی زنگ می‌خورد، بعد مشتری)؛ گزارش `telefonchy.smartcall`.
- همه با `isManager`/مجوز `calls` و `force-dynamic`.

## رابط کاربری و دسترسی
- صفحهٔ `/dashboard/admin/calls` (`components/AdminCalls.js`, استایل `.ac-*` در `globals.css`): وضعیت اتصال و آدرس وب‌هوک با دکمهٔ کپی، کادر توکن با دکمهٔ «بررسی توکن و ذخیره»، انتخاب سرویس/داخلی، فرم تماس سریع، فهرست تماس‌ها با جست‌وجو/فیلتر/به‌روزرسانی خودکار ۲۰ ثانیه‌ای و تطبیق‌های هر شماره.
- کلید مجوز `calls` در `lib/staffPermissions.js` (گروه ارتباطات) و آیتم منو «تماس‌ها (تلفن گویا)» در `components/DashboardNav.js`؛ `ADMIN_SEGMENTS.calls = 'calls'`.
- متغیر اختیاری `TELEFONCHY_WEBSERVICE_TOKEN` در `nextjs/.env.example` (اگر خالی باشد توکن از دیتابیس خوانده می‌شود).

## منابع کد
- `nextjs/lib/telefonchy.js`
- `nextjs/app/api/webhooks/telefonchy/route.js`
- `nextjs/app/api/admin/calls/route.js`
- `nextjs/app/api/admin/calls/config/route.js`
- `nextjs/app/api/admin/calls/smartcall/route.js`
- `nextjs/app/dashboard/admin/calls/page.js`
- `nextjs/components/AdminCalls.js`
- `nextjs/prisma/schema.prisma` (`TelefonchyCall`, `TelefonchyCallEvent`, `TelefonchyConfig`)
- `nextjs/prisma/migrations/20261226000000_telefonchy_calls/migration.sql`
