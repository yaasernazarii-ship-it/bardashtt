# پرداخت در فرم‌ساز

> فرم‌های عمومی می‌توانند پرداخت‌دار باشند: پاسخ‌دهنده فرم را پر می‌کند، پاسخ ذخیره می‌شود و بعد به درگاه زیبال می‌رود. وضعیت پرداخت هر نفر در پنل دیده می‌شود.

## مدل داده
- `Form.paymentEnabled`, `Form.paymentAmount` (تومان), `Form.paymentTitle`, `Form.paymentOptional`
- `FormResponse.paymentStatus` (`none|pending|paid|canceled|failed`), `paymentAmount`, `gatewayTrackId`, `gatewayRefId`, `paidAt`
- `Payment` نیاز به `userId` دارد و برای پاسخ‌دهندهٔ فرم (که حساب ندارد) مناسب نیست؛ به همین دلیل وضعیت پرداخت روی خودِ `FormResponse` نگه داشته می‌شود (مثل الگوی `BookOrder`).

## پیامک تأیید به پاسخ‌دهنده
- `Form.smsToRespondent` (کلید «پس از ثبت، پیامک تأیید برود» در `FormBuilder`). پیش‌فرض خاموش است تا فرم‌های موجود پیامک ناخواسته نفرستند.
- `nextjs/lib/formSms.js` — `sendFormSms({kind:'submitted'|'paid', phone, name, form, amount, refId})`. متن از رجیستری محتوا با کلیدهای `formSms.enabled` / `formSms.submitted` / `formSms.paid` می‌آید؛ جای‌نگهدارها `{نام} {فرم} {مبلغ} {کدپیگیری}`.
- شماره از `responseMobile` (اولین فیلد `tel` معتبر) و نام از `responseName` (اولین فیلد متنی) گرفته می‌شود.
- ارسال پس از ثبت فرم در `POST /api/forms/[slug]` (بدون await مسدودکننده) و پس از پرداخت موفق در `app/api/payment/callback` داخل بلوک `formResponse`. خطای پیامک هرگز ثبت فرم یا پرداخت را مختل نمی‌کند.
- لاگ: `form sms sent: <kind> ****<۴ رقم آخر> (n chars) id=<messageId>` یا `form sms failed: <reason>`.
- **قالب مصوب (مسیر اصلی)**: `formSms.templateId` (پیش‌فرض `412181` = «ثبت نام ورکشاپ» در پنل SMS.IR). قالب دو پارامتر دارد: `FULLNAME` (نام پاسخ‌دهنده) و `WORKSHOP` (نام ورکشاپ از `Form.smsWorkshop`، و اگر خالی باشد عنوان فرم). ارسال هر دو پارامتر انجام می‌شود؛ سرویس پارامتر اضافه را نادیده می‌گیرد. `sendFormSms` ابتدا `sendTemplateSms` را صدا می‌زند و فقط اگر قالب رد شد به متن آزاد برمی‌گردد. برای پیامک پرداخت، `formSms.paidTemplateId` (خالی = متن آزاد با مبلغ و کد پیگیری).
- **سقف ۲۵ کاراکتر پارامتر (۲۰۲۶-۱۲-۰۷):** هر مقدار پارامتر قالب با `clipParam` به ۲۵ کاراکتر کوتاه می‌شود؛ قبلاً عنوان بلند فرم (مثل «ثبت‌نام دوره‌های بازیگری برداشت» = ۳۰ کاراکتر) کل ارسال قالب را با خطای «طول رشته مقدار پارامتر، بیش از حد مجاز» رد می‌کرد و پیامک به متن آزاد می‌افتاد.
- `lib/sms.js` → `sanitizeSmsText` پیش از هر ارسال متنی: گیومهٔ فارسی « » و کاراکترهای تایپوگرافی (”“‘’–—، فاصلهٔ بی‌شکن، نشانه‌های جهت) را به شکل ساده تبدیل/حذف می‌کند؛ نیم‌فاصله دست‌نخورده می‌ماند.
- `smsDeliveryState(messageId)` وضعیت تحویل را از `/v1/send/{messageId}` می‌خواند: `1` = رسیده به گوشی، `7` = ناموفق/شماره نامعتبر.
- تشخیص واقعی ۲۰۲۶-۱۲-۰۵: ارسال از فرم کامل کار می‌کند (`id` ثبت و `deliveryState=1`). روی شمارهٔ `0910***6747` اپراتور `deliveryState=7` برگرداند (نرسید) در حالی که همان پیام به `0930***5551` در حد چند ثانیه رسید؛ یعنی مشکل در شماره/گوشی گیرنده بود، نه در کد.

## چرخه
1. `POST /api/forms/[slug]` اعتبارسنجی می‌کند، پاسخ را با `paymentStatus='pending'` می‌سازد، پیام بله می‌فرستد و `zibalRequest({orderId: response.id})` را صدا می‌زند؛ خروجی `redirectUrl` است.
2. `GET /api/payment/callback` با `trackId` ابتدا `Payment`، بعد `BookOrder` و بعد `FormResponse` را می‌جوید. `success!=1` ⇒ `canceled`؛ verify ناموفق ⇒ `failed`؛ verify موفق ⇒ `paid` + پیام بله + ریدایرکت به `/payment/result?status=success&ref=…&from=form`.
3. `verify` تنها منبع حقیقت است؛ مبلغ برگشتی با `paymentAmount×10` مقایسه می‌شود.

## رفتارهای محافظتی
- پرداخت الزامی و درگاه پیکربندی‌نشده ⇒ خطای 503 و **ثبت‌نشدن** پاسخ (تا ثبت‌نام ناقص به مدیر نرسد).
- پرداخت اختیاری ⇒ پاسخ ثبت می‌شود و اگر درگاه نبود فقط پیام موفقیت عادی برمی‌گردد.
- شکست در ساخت تراکنش ⇒ پاسخ با `pending` می‌ماند و پیام «با شما تماس می‌گیریم» برمی‌گردد؛ داده از دست نمی‌رود.
- `sanitizePayment` مبلغ کمتر از ۱۰۰۰ یا نامعتبر را رد می‌کند و `paymentEnabled` را خاموش نگه می‌دارد.
- `responseMobile` اولین فیلد `tel` معتبر را برای درگاه پیدا می‌کند.

## پوستر و آپلود عکس
- `Form.posterImage` — پوستر بالای فرم عمومی **بدون هیچ برشی**. هنگام آپلود با `uploadFile(file, { poster: true })` (کوئری `?poster=1` روی `/api/upload`) فایل فقط کوچک می‌شود: `sharp.resize({ width:1600, height:1600, fit:'inside', withoutEnlargement:true })` + WebP، پس نسبت اصلی و نوشته‌های پوستر حفظ می‌شود. نمایش: `width:100%; height:auto; max-height:78vh; object-fit:contain`؛ کادر با `aspect-ratio` قفل نمی‌شود. با `sanitizeImageUrl` فقط `/media/...` یا `https://` پذیرفته می‌شود.
  - تاریخچه: نسخهٔ اول پوستر را با `fit:'cover'` به ۱۶۰۰×۹۰۰ برش می‌داد و همین باعث «کراپ‌شدن» پوستر شد؛ حذف شد.
- نوع فیلد تازهٔ `image` («آپلود عکس») در `FIELD_TYPES`. پاسخ‌دهنده عکس را همان لحظه آپلود می‌کند و نشانی در مقدار فیلد می‌نشیند.
- `POST /api/forms/[slug]/upload` — مسیر عمومی و محافظت‌شده: فقط فرم منتشرشده‌ای که فیلد `image` دارد، فقط jpg/png/webp، سقف ۸ مگابایت، محدودیت نرخ ۱۰ در ساعت، تبدیل به WebP با حذف EXIF و تغییر جهت خودکار، ذخیره با پیشوند `form-` در `uploads/` تا مسیر `/media` عمومی بماند.
- `validateSubmission` برای نوع `image` فقط `/media/<name>` را می‌پذیرد؛ نشانی بیرونی رد می‌شود.
- نمایش: پنل پاسخ‌ها لینک «مشاهدهٔ عکس»، خروجی اکسل نشانی کامل، پیام بله هم نشانی کامل.

## پرداخت اقساطی
- `Form.paymentInstallments` (۱ تا ۲۴، پیش‌فرض ۱) و `Form.paymentIntervalDays` (پیش‌فرض ۳۰). هر دو از پنل `FormBuilder` تنظیم می‌شوند.
- مدل `FormInstallment`: `responseId`, `number`, `amount`, `dueDate`, `status` (`pending|paid|canceled|failed`), `gatewayTrackId`, `gatewayRefId`, `paidAt`؛ `@@unique([responseId, number])`.
- `FormResponse.payToken` (یکتا، ۳۲ کاراکتر تصادفی) لینک امن اقساط را می‌سازد: `/installments/<token>`.
- `lib/installments.js`: `splitAmount` (باقی‌ماندهٔ تقسیم روی قسط آخر تا جمع دقیقاً برابر مبلغ کل بماند)، `dueDates` (قسط اول امروز، بقیه هر `paymentIntervalDays`)، `normalizeInstallments`/`normalizeIntervalDays`، `installmentsAllowed` (هر قسط حداقل ۱۰٬۰۰۰ تومان).
- در `POST /api/forms/[slug]`: اگر تعداد اقساط > ۱ باشد، ردیف‌های `FormInstallment` ساخته و `payToken` ثبت می‌شود؛ به درگاه فقط **مبلغ قسط اول** می‌رود (`orderId = response.id`) و پاسخ `installmentsUrl` را برمی‌گرداند.
- `POST /api/forms/pay/[token]`: همیشه «اولین قسطِ پرداخت‌نشده» را با مبلغِ خودِ ردیف به درگاه می‌فرستد (`orderId = installment.id`)، پس کاربر نمی‌تواند مبلغ را دستکاری کند.
- در `app/api/payment/callback`: با `amountRial`، قسط متناظر پیدا و پرداخت‌شده می‌شود؛ `FormResponse.paymentStatus` فقط وقتی `paid` می‌شود که **همهٔ** اقساط تسویه شوند. پیام بله شامل «قسط n از m» است.
  - **تطبیق سه‌مرحله‌ای** (۲۰۲۶-۱۲-۰۶): اول قسطی که همین `trackId` روی خودش ثبت شده (`gatewayTrackId` قسط، از مسیر `/api/forms/pay/[token]`)، بعد اولین قسط پرداخت‌نشدهٔ هم‌مبلغ (پرداخت قسط اول هنگام ثبت‌نام)، و در آخر قسط هم‌مبلغِ پرداخت‌شده برای idempotent بودن رفرش. پیش از این، callback فقط `FormResponse.gatewayTrackId` را می‌جست؛ پرداخت قسط‌های بعدی از صفحهٔ اقساط پیدا نمی‌شد، یعنی پول کم می‌شد ولی قسط تسویه ثبت نمی‌شد.
  - لغو/شکست پرداختِ یک قسط فقط همان قسط را `canceled`/`failed` می‌کند و پاسخ فرم `pending` می‌ماند (قبلاً کل ثبت‌نام لغو می‌شد).
  - پیامک تأیید پرداخت برای قسط‌ها هم ارسال می‌شود (مبلغ همان قسط)؛ قبلاً بلوک پیامک بعد از `return` مسیر اقساط قرار داشت و هرگز اجرا نمی‌شد.
  - `back()` در callback توکن اقساط را با پارامتر `inst` به `/payment/result` می‌برد و آن صفحه دکمهٔ «صفحهٔ اقساط من» و خود لینک را نشان می‌دهد. بدون این، کاربر بعد از پرداخت قسط اول (که بی‌درنگ به درگاه می‌رفت) هیچ راهی به لینک اقساط نداشت.
- فیلد عددی (`number`): عددی که صفرِ ابتدایی دارد (کد ملی، کد پستی) به‌صورت **رشته** ذخیره می‌شود؛ قبلاً `Number()` صفر اول را می‌انداخت و «0012345678» به «12345678» تبدیل می‌شد.
- صفحهٔ عمومی `app/installments/[token]/page.js`: خلاصهٔ مبلغ کل/پرداخت‌شده/مانده، قسط بعدی با دکمهٔ پرداخت، و فهرست اقساط با سررسید و وضعیت.
- **نمایش اقساط در فرم عمومی** (`app/f/[slug]/page.js` + `PublicForm`): صفحهٔ فرم `paymentInstallments`/`paymentIntervalDays` را می‌خواند و طرح را با `splitAmount` می‌سازد. کادر پرداخت، تیک «پرداخت اقساطی: n قسط، هر x روز — جمع …» را نشان می‌دهد (پیش‌فرض تیک‌خورده، چون مدیر همین را تنظیم کرده) و مبلغ دکمه هم همان لحظه بین «قسط اول» و «کل مبلغ» عوض می‌شود. تا پیش از این، تنظیم اقساط فقط در پنل ذخیره می‌شد و فرم عمومی هیچ اشاره‌ای به آن نداشت (شکایت «تیک اقساط وجود داره ولی در فرم اعمال نمیشه»).
- اگر پاسخ‌دهنده تیک اقساط را بردارد، کلاینت `installments:false` می‌فرستد؛ `POST /api/forms/[slug]` در این حالت ردیف اقساطی نمی‌سازد و کل مبلغ را به درگاه می‌فرستد. نبودِ این کلید یعنی رفتار قبلی (اقساطی).
- `PublicForm` پس از ثبت، `installmentsUrl` را با دکمهٔ کپی نشان می‌دهد.
- در بخش مالی: `formPayments[].installments = {count, paidCount, paidSum, total, nextDue}` و در کارت، «x از y قسط پرداخت شده · مانده · سررسید بعدی».

## یادآوری پیامکیِ ثبت‌نام نیمه‌کاره (۲۰۲۶-۱۲-۰۷)
- `lib/formPaymentReminders.js` → `sendFormPaymentReminders()`: پاسخ‌هایی با `paymentStatus='pending'` که از `formReminderSms.delayMinutes` (پیش‌فرض ۶۰) گذشته و هنوز `reminderSmsSentAt` ندارند، **یک‌بار** پیامک یادآوری با لینک پرداخت می‌گیرند.
- لینک: اگر `payToken` دارد (فرم اقساطی) → `${site}/installments/<token>`؛ وگرنه یک تراکنش تازهٔ زیبال ساخته و `gatewayTrackId` پاسخ به آن به‌روز می‌شود تا callback همان پاسخ را پیدا کند (همان الگوی [[concepts/sms-notifications]] یادآوری سبد کتاب).
- «مبلغ باقی‌مانده» = جمع اقساطِ پرداخت‌نشده، یا مبلغ کل در پرداخت یک‌جا.
- ضد تکرار: `reminderSmsClaimedAt` (قفل شرطی ۱۰ دقیقه‌ای، مثل `BookOrder`) + `reminderSmsSentAt` فقط پس از ارسال موفق. شمارهٔ نامعتبر → `reminderSmsSentAt` پر می‌شود تا هر دور دوباره بررسی نشود (لاگ `form reminder sms skipped: no valid mobile`).
- متن و کلیدها از پنل: گروه «پیامک یادآوری ثبت‌نام نیمه‌کاره» با `formReminderSms.{enabled,delayMinutes,text}` و جای‌نگهدارهای `{نام} {فرم} {مبلغ} {لینک}`؛ «خاموش» ارسال را متوقف می‌کند.
- اجرا: `tools/form-payment-reminders.mjs` + کران هر ۱۵ دقیقه؛ لاگ در `/home/ubuntu/form-payment-reminders.log` با خط `form-payment-reminders: checked=… sent=…`.

## گزارش در بخش مالی
- `GET /api/admin/payments` علاوه بر `Payment`ها، `formPayments` را هم برمی‌گرداند: پاسخ‌های فرم با `paymentStatus != 'none'` (حداکثر ۵۰۰ مورد) همراه با نام/موبایل استخراج‌شده با `responseName`/`responseMobile`، مبلغ، وضعیت، شمارهٔ پیگیری و `formTitle`/`formSlug`.
- `components/AdminPayments.js` بخش «پرداخت‌های فرم‌ها» را زیر فهرست هنرجویان نشان می‌دهد (فقط وقتی رکوردی وجود دارد) و یک کارت آمار «وصول از فرم‌ها» با جمع مبلغ پرداخت‌شده و تعداد اضافه می‌کند. جست‌وجوی بالای صفحه روی این فهرست هم اعمال می‌شود.
- برچسب وضعیت `failed` (ناموفق) به `STATUS` و کلاس `pay-badge--failed` اضافه شد.

## پنل
- `components/FormBuilder.js` بخش «پرداخت و شهریه»: کلید فعال‌سازی، مبلغ، بابت پرداخت، پرداخت اختیاری؛ پیش‌نمایش هم مبلغ را نشان می‌دهد.
- در بخش تنظیمات فرم، کادر راهنمای `fb-note` همیشه (نه فقط وقتی فیلد شماره هست) مسیر تغییر متن پیامک را نشان می‌دهد: «متن پیامک را در پنل ← «متن‌های سایت» ← «پیامک تأیید فرم‌ها»». «متن‌های سایت» لینک به `/dashboard/admin/content#formSms` است و `AdminSiteContent` با هش `#<groupId>` همان بخش را باز و به آن اسکرول می‌کند.
- `components/FormResponses.js` ستون «پرداخت» با برچسب رنگی؛ `responsesCsv` سه ستون وضعیت/مبلغ/پیگیری اضافه می‌کند (فقط وقتی فرم پرداخت دارد).

## منابع کد
- `nextjs/app/api/forms/[slug]/route.js`
- `nextjs/app/api/forms/[slug]/upload/route.js` — آپلود عمومی عکس پاسخ‌دهنده
- `nextjs/app/api/payment/callback/route.js`
- `nextjs/lib/forms.js` — `sanitizePayment`, `responseMobile`, `responsesCsv`
- `nextjs/lib/zibal.js`
- `nextjs/components/{PublicForm,FormBuilder,FormResponses}.js`

## آمار بازدید فرم
- مدل `FormView`: یک ردیف برای هر بازدید (`formId`, `visitorHash`, `source`, `createdAt`). IP خام ذخیره نمی‌شود؛ فقط `sha256(ip+ua+salt)` کوتاه‌شده تا «بازدیدکنندهٔ یکتا» قابل شمارش باشد. `source` از ارجاع‌دهنده: `bale|eitaa|rubika|instagram|site|direct|other`.
- `lib/formViews.js`: `recordFormView` (از `app/f/[slug]/page.js` برای فرم منتشرشده) — ربات‌ها (`BOT_UA`)، پیش‌نمایش لینک پیام‌رسان‌ها، `next-router-prefetch` و بازدیدِ مدیر/ادیتورِ واردشده شمرده نمی‌شوند. `formViewStats` (کل/یکتا/امروز با یک کوئری `GROUP BY`) و `formViewDaily` (روند ۱۴ روزه).
- نکتهٔ پیاده‌سازی: کوئری صفحهٔ فرم باید `id: true` را هم `select` کند؛ بدون آن `recordFormView` بی‌صدا رد می‌شد (خطا عمداً بلعیده می‌شود تا نمایش فرم شکست نخورد).
- پنل: فهرست فرم‌ها («x بازدید · y نفر · امروز z»)، صفحهٔ پاسخ‌ها (کارت‌های بازدید کل/یکتا/امروز/پاسخ و نمودار میله‌ای ۱۴ روز)، و همان آمار در `GET /api/admin/forms`.

## پیامک پس از ثبت در همهٔ فرم‌ها (۲۰۲۶-۱۲-۰۷)
- `Form.smsToRespondent` پیش‌فرضش **روشن** شد (schema + تیک پنل) و همهٔ فرم‌های موجود هم روشن شدند؛ یعنی هر پاسخ تازه، پیامک تأیید می‌گیرد مگر مدیر برای یک فرم خاص خاموشش کند.
- `responseMobile` حالا اگر فرم فیلد `tel` نداشته باشد، فیلد **متنی** با برچسب موبایل/همراه/تلفن/تماس/شماره (یا phone/mobile/tel) را هم بررسی می‌کند و اگر مقدارش شمارهٔ معتبر باشد همان را برای پیامک برمی‌گرداند. این‌طور فرم‌های قدیمی که شماره را در فیلد متنی می‌گیرند هم پیامک می‌گیرند.
- `FormBuilder` هشدار «فرم فیلد شماره ندارد» را با همین قاعده نشان می‌دهد (`isPhoneField`).
- اگر پیامک روشن باشد ولی شمارهٔ معتبری پیدا نشود، در لاگ `form sms skipped: no valid mobile <form.slug>` ثبت می‌شود.
- تست واقعی: فرم آزمایشی رایگان با شماره در فیلد متنی → ارسال با قالب `412181` و `deliveryState=1` برای شماره مدیر.
