# گزارش تماس و پیگیری ثبت‌نام‌ها

> در صفحهٔ «پاسخ‌های فرم» هر ثبت‌نام یک خط زمانی از تماس‌ها و پیگیری‌های کارشناسان دارد؛ اولین گزارش «تماس» و گزارش‌های بعدی «پیگیری» است و هر گزارش می‌تواند تاریخ پیگیری بعدی را تعیین کند. ثبت گزارش برای هر ثبت‌نام الزامی است (مثل صفحهٔ «تماس‌ها»).

## مدل داده
- `FormResponseCall`: `id`, `responseId` (حذف آبشاری با پاسخ), `kind` (`call|followup`), `result` (`answered|no_answer|registered|not_interested`), `note` (حداکثر ۲۰۰۰ کاراکتر), `nextFollowUpOn` (رشتهٔ `YYYY-MM-DD` به وقت تهران، `null` = بدون پیگیری بعدی), `authorId`, `authorName` (عکس‌لحظه‌ای از نام کاربر), `createdAt`, `updatedAt`.
- ایندکس‌ها: `[responseId, createdAt]` و `[nextFollowUpOn]`. رابطهٔ `FormResponse.calls FormResponseCall[]`.
- `lib/formCalls.js` (بدون وابستگی Node، مشترک کلاینت و سرور): ثابت‌ها/برچسب‌ها (`CALL_RESULTS`, `CLOSED_RESULTS`)، `sanitizeCallInput`، `tehranDayKey`/`isDayKey`/`addDays` (اعتبارسنجی روز واقعی و بازهٔ ±۱ سال)، `callStatus`, `shortDay`/`fullDay`/`relativeDay` با تقویم شمسی.

## وضعیت پرونده (مشتق از آخرین گزارش)
- بدون گزارش ⇒ `callStatus` مقدار `{ key: 'none', label: 'بدون گزارش' }` می‌دهد.
- `nextFollowUpOn` در گذشته/امروز/آینده ⇒ «پیگیری عقب‌افتاده (n روز)» / «پیگیری امروز» / «پیگیری <تاریخ>».
- `nextFollowUpOn=null` ⇒ بسته: `registered` «ثبت‌نام نهایی»، `not_interested` «منصرف شد»، غیر آن «بدون پیگیری».
- نتیجه‌های بسته (`registered`, `not_interested`) در `sanitizeCallInput` همیشه `nextFollowUpOn` را `null` می‌کنند.

## API
- `GET /api/admin/forms/[id]/call-logs?responseId=…` — فهرست گزارش‌های یک پاسخ (جدیدترین اول، سقف ۲۰۰).
- `POST /api/admin/forms/[id]/call-logs` — ثبت گزارش؛ `kind` خودکار است (اولین گزارش `call`، بقیه `followup`). اگر پاسخ «تازه» بود همان لحظه `isRead=true` می‌شود.
- `PATCH/DELETE /api/admin/forms/[id]/call-logs/[callId]` — ویرایش (نوع گزارش عوض نمی‌شود) یا حذف یک گزارش؛ مالکیت با `response.formId` بررسی می‌شود.
- `GET /api/admin/forms/[id]/responses` هر پاسخ را با `call` (خلاصهٔ آخرین تماس) برمی‌گرداند و با `?format=csv` دو ستون «آخرین نتیجهٔ تماس» و «تاریخ پیگیری بعدی» به خروجی اکسل اضافه می‌شود (`responsesCsv(..., {calls})`)؛ تاریخ پیگیری در اکسل با `toLocaleDateString('fa-IR')` شمسی نوشته می‌شود.
- `PATCH /api/admin/forms/[id]/responses` با بدنهٔ `{responseId}` فقط همان پاسخ را خوانده‌شده می‌کند؛ بدون بدنه همه را.
- محافظت همهٔ مسیرها: `isManager(getSessionUser())` مثل بقیهٔ APIهای ادمین فرم‌ها.

## رابط کاربری (`components/FormResponses.js`)
- چیدمان دو‌پنلی (`.fc-*` در `app/globals.css`): ستون فهرست چسبان با جست‌وجو، فیلترهای شمارش‌دار (همه، بدون گزارش، پیگیری امروز/عقب‌افتاده، در انتظار پیگیری، بسته‌شده) و ردیف‌های فشرده با نام/شماره/تاریخ/برچسب وضعیت/نشان تازه/وضعیت پرداخت؛ پنل جزئیات با مشخصات پاسخ، فرم ثبت/ویرایش گزارش و خط زمانی (جدیدترین اول).
- **الزام گزارش (هماتاق صفحهٔ «تماس‌ها»):** ثبت‌نام بدون گزارش با کلاس `is-unreported` (نوار کهربایی کنار ردیف) و برچسب `.fc-req` «ثبت گزارش الزامی است» به‌جای برچسب وضعیت مشخص می‌شود؛ در سربرگ صفحه دکمهٔ شمارندهٔ `.fc-unrep-btn` «n بدون گزارش (الزامی)» فیلتر `none` را فعال می‌کند و در جزئیات، بنر `.fc-required` «ثبت گزارش برای این ثبت‌نام الزامی است.» نشان داده می‌شود. صفحهٔ «تماس‌ها» هم گزارش‌های `FormResponseCall` پاسخ‌های فرمِ هم‌شماره را می‌بیند و تماس را گزارش‌شده حساب می‌کند.
- فرم گزارش برای ثبت‌نام بدون گزارش همیشه باز است (`composerVisible = !selected.call || composerOpen || editing`) و برای ثبت‌نام گزارش‌دار با دکمهٔ «ثبت پیگیری» باز/جمع می‌شود؛ پس از ثبت، بسته و پس از حذف آخرین گزارش باز می‌شود. سابمیت بدون یادداشت و بدون تاریخ پیگیری با پیام «ثبت گزارش الزامی است؛ ...» (`.fc-compose` + `composerError`) رد می‌شود و سرور هم با `sanitizeCallInput` همان را ۴۰۰ برمی‌گرداند. پیام خالی فیلتر «بدون گزارش»: «همهٔ ثبت‌نام‌ها گزارش دارند؛ ثبت‌نام بدون گزارشی پیدا نشد.»
- انتخاب از `?r=<id>` (پارامتر آدرس) یا اولین ثبت‌نام؛ گزارش‌ها هر ثبت‌نام یک‌بار از API گرفته و در state کش می‌شوند؛ باز کردن پاسخ تازه آن را خوانده‌شده می‌کند.
- فرم گزارش: انتخاب نتیجه با دکمه‌های قرصی، یادداشت، میان‌برهای تاریخ پیگیری (فردا/۲/۳ روز بعد/هفتهٔ بعد/۲ هفته بعد/بدون پیگیری) یا `ShamsiDateField` (تقویم شمسی؛ با `min={todayKey}` روزهای گذشته غیرفعال‌اند و مقدار بیرونی همان کلید میلادی `YYYY-MM-DD` است)؛ پیش‌فرض ۲ روز بعد؛ با نتیجهٔ بسته تاریخ پاک می‌شود. ویرایش، همان فرم را در حالت `PATCH` استفاده می‌کند. همهٔ تاریخ‌های نمایشی (تاریخ ثبت، تاریخ/ساعت تماس و پیگیری) با `Intl.DateTimeFormat('fa-IR')` شمسی‌اند.
- حذف پاسخ همچنان از `DELETE .../responses?responseId=` و `router.refresh()` است؛ گزارش‌ها با آبشار حذف می‌شوند. صفحهٔ سروری پاسخ‌ها `include: { calls: take 1 }` دارد و `initialSelectedId` را از `searchParams.r` می‌دهد.

## منابع کد
- `nextjs/lib/formCalls.js`
- `nextjs/app/api/admin/forms/[id]/call-logs/route.js`
- `nextjs/app/api/admin/forms/[id]/call-logs/[callId]/route.js`
- `nextjs/app/api/admin/forms/[id]/responses/route.js`
- `nextjs/app/dashboard/admin/forms/[id]/responses/page.js`
- `nextjs/components/FormResponses.js`
- `nextjs/lib/forms.js` (`responsesCsv`)
- `nextjs/prisma/schema.prisma` (`FormResponseCall`)
