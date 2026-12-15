# پیامک خودکار

> پیامک‌های سایت از پنل SMS.IR با خط اختصاصی `30002108027171` می‌روند و پنج مسیر مستقل دارند. هر مسیر خطای خودش را می‌بلعد تا ثبت فرم/کلاس/پرداخت هرگز به‌خاطر پیامک شکست نخورد.

## زیرساخت
- `nextjs/lib/sms.js` — `sendTemplateSms` (قالب مصوب، `POST /v1/send/verify`) و `sendTextSms` (متن آزاد، `POST /v1/send/bulk` با `lineNumber`)، `sanitizeSmsText` (گیومهٔ فارسی و کاراکترهای تایپوگرافی)، `smsDeliveryState(messageId)` (`1` = رسیده، `7` = ناموفق).
- کلیدها فقط از `.env`: `SMS_IR_API_KEY`، `SMS_IR_LINE_NUMBER`، `SMS_IR_TEMPLATE_ID` (کد تأیید)، `SMS_IR_GROUP_TEMPLATE_ID` (پیش‌فرض `162830`)، `SMS_IR_GROUP_PARAM_NAME` (پیش‌فرض `CODE`).
- متن‌های قابل ویرایش در رجیستری محتوا: `purchaseSms.*` و `formSms.*`؛ کلید `*.enabled` با مقدار «خاموش» ارسال را متوقف می‌کند.
- اعتبار و صحت کلید را می‌توان با `GET https://api.sms.ir/v1/credit` (فقط خواندن) سنجید.

## مسیرها
1. **فرم عمومی** — `lib/formSms.js`: قالب مصوب `formSms.templateId` (پیش‌فرض `412181`، پارامترهای `FULLNAME` و `WORKSHOP`) و بازگشت به متن آزاد. پس از ثبت و پس از پرداخت (شامل هر قسط). جزئیات در [[concepts/form-payments]].
2. **خرید و پرداخت** — `lib/purchaseSms.js`: `sendPurchaseSms` با `purchaseSms.course`/`book`. از `PATCH /api/admin/payments/[id]` (`markPaid`) و مسیر پرداخت آنلاین صدا زده می‌شود.
3. **ثبت پرداخت جدید** — `POST /api/admin/payments` با `paid:true` پرداخت را «پرداخت‌شده» می‌سازد و همان پیامک تأیید را می‌فرستد؛ با `notifyLink:true` فاکتور «در انتظار» می‌ماند و `sendPaymentLinkSms` لینک `/dashboard/pay/<id>` را پیامک می‌کند (متن `purchaseSms.paymentLink`). بدون هیچ‌کدام، فقط فاکتور ثبت می‌شود و پیامکی نمی‌رود.
4. **تایم کلاس** — `POST/PATCH /api/admin/sessions` اعضای فعال کلاس (`role=student`, `active`, بدون `deletedAt`) را در صف می‌ریزد؛ متن قالب `162830` با شناسهٔ گروه، که مسیر کوتاه `/{groupId}` به برنامهٔ هنرجو هدایت می‌شود. ویرایش تایم فقط وقتی پیامک می‌فرستد که `startsAt` عوض شود.
5. **پیام در گروه** — `lib/chatGroups.js` → `postMessage` برای همهٔ اعضای گروه به‌جز فرستنده در صف می‌ریزد.
6. **دعوت به ساخت رزومه** — `lib/resumeInviteSms.js`: هر هنرجوی فعال (`role=student`, `active`, بدون `deletedAt`) که `actorResume` ندارد و `User.resumeInviteSmsSentAt` خالی است، یک‌بار پیامک دعوت با لینک `${site}/dashboard/resume` می‌گیرد. شمارهٔ نامعتبر هم علامت می‌خورد تا هر اجرا دوباره بررسی نشود. متن از `resumeInviteSms.text` (جای‌نگهدارهای `{نام} {لینک}`) و کلید `resumeInviteSms.enabled` («خاموش») از رجیستری محتوا می‌آید. از پنل ← «دعوت به ساخت رزومه» (`/dashboard/admin/resume-invite`، دسترسی `resumes`) با دکمهٔ ارسال اجرا می‌شود؛ API آن `GET/POST /api/admin/resume-invite-sms` است و شمارهٔ کامل به مرورگر نمی‌رود. ۲۰۲۶-۱۲-۰۷: برای ۲۶ هنرجوی بدون رزومه اجرا شد (۲۶ ارسال موفق، ۰ خطا، ۰ باقی‌مانده).

## صفحهٔ «پیامک‌ها» در پنل (۲۰۲۶-۱۲-۰۷)
- `/dashboard/admin/sms` (منو: ارتباطات ← پیامک‌ها) همهٔ کارهای پیامکی را یک‌جا جمع می‌کند: کارت‌های اعتبار/خط/صف/شمار هنرجوی قابل پیامک، ویرایش متن همهٔ پیامک‌های خودکار با کلید روشن/خاموش، ارسال به یک شماره یا به همهٔ هنرجویان، و تاریخچهٔ ارسال‌ها.
- ویرایش متن از همان صفحه با `POST /api/admin/content` انجام می‌شود (همان کلیدهای `formSms`, `formReminderSms`, `purchaseSms`, `bookOrderReminderSms`, `resumeInviteSms`)؛ صفحهٔ «متن‌های سایت» دست‌نخورده مانده است.
- `lib/smsAdmin.js`: `smsOverview` (اعتبار از `GET /v1/credit`، خط، شمارش صف، شمار هنرجوی دارای شمارهٔ معتبر)، `recentSms` (شماره ماسک‌شده)، `sendManualSms` (یک شماره یا گروهی؛ هر ردیف در `SmsMessage` ثبت می‌شود).
- `POST /api/admin/sms`: ارسال گروهی فقط با `confirm: 'send-all'`؛ شمارهٔ نامعتبر/متن خالی/متن بیش از ۱۰۰۰ کاراکتر ۴۰۰ می‌گیرد. ارسال‌های دستی و گروهی در `AuditLog` هم ثبت می‌شوند.
- مدل `SmsMessage` (phone, body, kind, status, providerId, error, actorName, userId, batchId): دفتر ارسال‌های پنل. ارسال‌های خودکارِ دعوت رزومه (`resume_invite`)، یادآوری فرم (`form_reminder`) و رد عکس یا اتود رزومه (`resume_reject`) هم در همین جدول نوشته می‌شوند.
- مجوز جدید `sms` در `lib/staffPermissions.js` (گروه ارتباطات) و نگاشت `ADMIN_SEGMENTS.sms`؛ مدیر/ادیتور به‌طور پیش‌فرض دسترسی دارند.
- تست ۲۰۲۶-۱۲-۰۷: صفحه ۲۰۰، API ۲۰۰، اعتبار ۲۶۰.۶، ارسال آزمایشی به شمارهٔ مدیر موفق، سه حالت خطای اعتبارسنجی درست برگشتند.
- **کارایی (۲۰۲۶-۱۲-۰۷):** صفحه کند بود چون `/api/admin/content` کل رجیستری ۳۲ گروه را می‌آورد (۵۷ کیلوبایت) و صفحه تا رسیدنش هیچ‌چیز نشان نمی‌داد، اعتبار هر بار از SMS.IR خوانده می‌شد، و هر کلید در متن، کل ۴۰ ورودی و جدول تاریخچه را دوباره رندر می‌کرد. حالا: `GET /api/admin/content?groups=...` فقط گروه‌های خواسته‌شده را می‌دهد (۵ گروه = ۳٫۸ کیلوبایت، ۱۵ برابر کمتر؛ بدون پارامتر رفتار قبلی است)، دو درخواست موازی‌اند و بخش بالایی منتظر متن‌ها نمی‌ماند، `SmsTextCard` با `memo` و state محلی فقط خودش را رندر می‌کند، و `smsCredit()` نتیجه را ۹۰ ثانیه کش می‌کند با مهلت ۳٫۵ ثانیه (قبلاً ۱۰ ثانیه) و در خطا آخرین مقدار معلوم را برمی‌گرداند.
- **کارایی پنل:** `components/DashboardOverlays.js` جای `BardashtAI` و `SupportChat` را در `app/dashboard/layout.js` گرفته و آن‌ها را با `next/dynamic({ssr:false})` بعد از `requestIdleCallback` بارگذاری می‌کند تا در باندل مشترک هر صفحهٔ پنل نباشند. `app/dashboard/loading.js` هم اسکلت بارگذاری نشان می‌دهد.
- زمان پاسخ اندازه‌گیری‌شده روی سرور: `smsOverview` ۲۸۹ms (شامل تماس SMS.IR)، `recentSms` ۹ms؛ صفحهٔ `/dashboard/admin/sms` ۳۶ms و صفحهٔ اصلی سایت ۶۹ms.

## پیامک لینک پرداخت شهریه با انتخاب هنرجو (۲۰۲۶-۱۲-۱۵)
- در `/dashboard/admin/sms` دکمهٔ سوم بخش ارسال اضافه شد: «به هنرجو — پیامک شهریه». مدیر هنرجویانِ فعال با شمارهٔ معتبر را خودش تیک می‌زند (یک نفر یا چند نفر؛ فهرست کامل تا ۲۰۰ نفر، نه فقط ۲۰ نفر آخر؛ `q` روی نام/نام کاربری/موبایل، شماره فقط ماسک‌شده، کنار هر هنرجو تعداد فاکتور در انتظار)، برای هرکدام یکی از فاکتورهای `pending` را برمی‌دارد یا فاکتور جدیدِ شهریه (بابت + مبلغ ≥ ۱۰۰۰؛ برای چند نفر با بابت/مبلغ مشترک، یک فاکتور برای هر نفر) می‌سازد؛ متن از `purchaseSms.paymentLink` با لینک `${site}/dashboard/pay/<paymentId>` ساخته و برای همه پیش‌نمایش می‌شود. «تیک همهٔ نتایج» و «پاک کردن انتخاب‌ها» هم هست.
- `lib/smsAdmin.js`: `searchStudentsForSms` (۲۰۰ نتیجه + `pendingCount` از `groupBy` پرداخت‌های `pending`)، `tuitionStudentContext`، `tuitionStudentsContext(userIds)` (زمینهٔ چند هنرجو + `skipped` برای غیرفعال/بدون شماره + `defaultTitle` مشترک اگر همه دورهٔ یکسان دارند)، `cleanTuitionInvoice`، `planTuitionItem` (اعتبارسنجی همهٔ ردیف‌ها پیش از هر اثر جانبی)، `executeTuitionPlan`، `sendTuitionPaymentSms` (تک‌نفره، همان پاسخ قبلی) و `sendTuitionPaymentSmsBatch({ items, actor })` (سقف `TUITION_BATCH_LIMIT = 100`، حذف تکراری‌های `userId:paymentId`، ارسال پی‌درپی؛ هر ارسال در `SmsMessage` با `kind: 'tuition_link'`؛ اگر یک ردیف نامعتبر باشد هیچ فاکتوری ساخته و هیچ پیامکی فرستاده نمی‌شود). کلید خاموش/روشن `purchaseSms.enabled` اعمال نمی‌شود چون ارسال دستی است.
- API: `GET/POST /api/admin/sms/tuition` (مجوز `sms`). GET: `?userIds=a,b,c` زمینهٔ چند هنرجو، `?userId=` زمینهٔ یکی، بدون پارامتر جست‌وجو. POST: `{ items: [{ userId, paymentId } | { userId, title, amount }] }` گروهی (پاسخ `{ok, count, sent, failed, created, results}`) و بدنهٔ تک‌نفرهٔ قبلی هنوز پشتیبانی می‌شود؛ خطای اعتبارسنجی ۴۰۰، و کامیابی در `AuditLog` با `sms.tuition.send` ثبت می‌شود. UI در `components/AdminSms.js` → `TuitionSmsPanel` (دو مرحله: انتخاب هنرجویان ← انتخاب فاکتور/فاکتور جدید و ارسال).
- `lib/smsText.js` (جدید، بدون وابستگی سمت سرور): `fillSmsTemplate` و `paymentLinkSmsText` حالا مشترک بین `lib/purchaseSms.js` و پیش‌نمایش پنل‌اند تا متن دقیقاً یکی باشد. `maskMobile` در `smsAdmin.js` مشترک شد.
- تست ۲۰۲۶-۱۲-۱۵: جست‌وجو ۳۴ هنرجوی دارای شمارهٔ معتبر (۸ نفر با فاکتور در انتظار)، جست‌وجوی نام و رقم موبایل، زمینهٔ چند هنرجو، و اعتبارسنجی‌های بی‌اثر (فاکتور ناموجود/بدون بابت/کاربر نامعتبر/بیش از ۱۰۰ ردیف) درست؛ استقرار ۱۷:۵۲ و صفحهٔ زنده ۲۰۰. عمداً هیچ پیامک واقعی به هنرجو فرستاده نشد.

## صف و تحویل
- `SmsNotificationQueue` + `lib/smsQueue.js`: `enqueueSmsForUsers` فقط هنرجوی فعال با شمارهٔ معتبر را نگه می‌دارد و با `dedupeKey` از تکرار جلوگیری می‌کند.
- `processSmsQueue` بلافاصله بعد از ثبت صدا زده می‌شود و کران هر دقیقه (`/usr/local/bin/process-bardasht-sms-queue` → `POST /api/internal/sms-queue` با `SMS_QUEUE_SECRET`) هم صف را جلو می‌برد. شکست → `pending` با `nextAttemptAt` دو دقیقه بعد و `lastError`.
- از ۲۰۲۶-۱۲-۰۷ ارسال و شکست هر ردیف در لاگ ثبت می‌شود (`sms queue sent:` / `sms queue failed:` با چهار رقم آخر شماره) و شمارهٔ نامعتبرِ حذف‌شده هم هشدار می‌دهد.
- قالب `162830` فقط برای شناسهٔ ۲۵کاراکتری cuid فعال می‌شود (`/^c[a-z0-9]{24}$/`)؛ برای شناسهٔ کوتاه، متن آزاد می‌رود.

## بررسی ۲۰۲۶-۱۲-۰۷
- کلید و اعتبار سالم بودند و هر سه مسیر کلاس، گروه و پرداخت با درخواست واقعی پیامک فرستادند و `deliveryState=1` گرفتند (شامل ارسال آزمایشی به شمارهٔ مدیر).
- علت شکایت «پیامک نمی‌آید»: **ثبت پرداخت جدید** پرداخت را «در انتظار» می‌ساخت و هیچ پیامکی نمی‌فرستاد؛ پیامک فقط بعد از زدن «ثبت پرداختِ دستی» می‌رفت. گزینهٔ «دریافت شد» به فرم اضافه شد.
- ۹ هنرجو از ۱۶ هنرجوی متصل به کلاس‌ها `active=false` هستند و پیامک نمی‌گیرند؛ این رفتار عمدی است.

## بازبینی دوم ۲۰۲۶-۱۲-۰۷ (همهٔ مسیرها)
- **باگ بزرگ رفع‌شده:** در نسخهٔ مستقر `app/api/student/chat-groups/[id]/route.js` و `direct-chats/[id]` تابع `isLocked` بدون `await` صدا زده می‌شد؛ Promise همیشه truthy است، پس **هر پیام هنرجو در گروه و چت مستقیم با خطای ۴۲۹ «تعداد پیام زیاد بود» رد می‌شد** و در نتیجه هیچ پیام گروهی‌ای هم ثبت نمی‌شد تا پیامک برود. نسخهٔ درست (`await isLocked` / `await recordFailure`) مستقر شد. درس: هنگام بیلد جدید، اختلاف کد محلی و سرور را با `md5sum -c` بررسی کن.
- **یادآوری سبد رهاشدهٔ کتاب هرگز اجرا نمی‌شد:** `tools/book-order-reminders.mjs` وجود داشت ولی هیچ ورودی‌ای در cron نداشت. حالا هر ۱۵ دقیقه اجرا می‌شود و در `/home/ubuntu/book-order-reminders.log` ثبت می‌شود.
- تست زندهٔ همهٔ مسیرها با دادهٔ موقت: تایم کلاس جدید، تغییر تایم کلاس (`timeChanged`)، پیام هنرجو در گروه (پیامک به هنرجوی دیگر)، خرید کتاب (`paid`)، ثبت پرداخت، OTP، فرم. همه در صف/لاگ تأیید شدند.
- پیامک موفقِ خرید و لینک پرداخت هم حالا در لاگ ثبت می‌شود (`purchase sms sent:` / `payment link sms sent:`).
- مسیرهایی که عمداً پیامک ندارند: تأیید ثبت‌نام و صدور نام کاربری/رمز (فقط در پنل نمایش داده می‌شود)، پیام مستقیم، آزمون و گواهی‌نامه، بیمه.
- توجه: پیامک «ثبت‌نام انجام شد» فرم بلافاصله پس از پر کردن فرم می‌رود، حتی اگر پرداخت انجام نشود.

## منابع کد
- `nextjs/lib/sms.js`، `nextjs/lib/smsQueue.js`، `nextjs/lib/purchaseSms.js`، `nextjs/lib/formSms.js`
- `nextjs/app/api/admin/payments/route.js` و `[id]/route.js`، `nextjs/app/api/admin/sessions/route.js` و `[id]/route.js`
- `nextjs/lib/chatGroups.js`، `nextjs/app/api/internal/sms-queue/route.js`
- `nextjs/app/[groupLink]/route.js` — مسیر کوتاه پیامک کلاس/گروه
