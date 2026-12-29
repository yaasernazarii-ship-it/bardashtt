# اتوماسیون نامه‌نگاری اداری (درون‌سازمانی و برون‌سازمانی)

> زیرسیستم مکاتبات اداری داخل همین اپ Next.js: دفتر ثبت/اندیکاتور با شماره‌گذاری خودکار، ارجاع و گردش کار، امضا و پاراف، پیگیری، پاسخ‌نامه، پیوست، قالب، گزارش و خروجی CSV، جست‌وجوی بیرونی با کد رهگیری و نسخهٔ چاپی سربرگ‌دار.

## مدل داده (`prisma/schema.prisma`، اعمال با `prisma db push` در `deploy/safe-deploy.sh --migrate` — مهاجرت جداگانه ندارد)
- `Letter` (از خط ~۱۷۴۵): `publicCode` یکتا (کد رهگیری/استعلام بیرونی، `makePublicCode`), `kind` (`incoming|outgoing|internal`), `docType` (`letter|circular|directive|instruction|report|minutes|notice|invitation|other`), `subject`, `body`, `summary`, شماره‌ها (`registerNo`, `indicatorNo`, `letterNo`, `archiveNo`, `sequenceYear`, `registerSeq`), `priority` (`normal|urgent|very_urgent|instant`), `confidentiality` (`normal|confidential|secret`), `status` (`draft|registered|in_progress|pending_signature|signed|dispatched|answered|archived|canceled`), `deliveryMethod`, `pageCount`, `copies`, `tags[]`, فرستنده/گیرندهٔ بیرونی (`senderName/Title/Org`, `recipientName/Title/Org`, `counterpartyId`), واحدها (`sourceUnitId`, `targetUnitId`), تاریخ‌ها (`letterDate`, `receivedDate`, `dueDate` رشته‌های `YYYY-MM-DD` تهران؛ `sentAt`, `archivedAt`, `closedAt` لحظه), اتصال پاسخ (`inReplyToId`/`replies`)، سازنده، و روابط attachments/recipients/signatures/workflowSteps/referrals/followups/events/notes.
- `OrgUnit` + `OrgUnitMember`: واحدهای سازمانی با `code` (پیشوند شمارهٔ اندیکاتور) و اعضای دارای نقش (`LETTER_UNIT_ROLES`).
- `Counterparty`: طرف‌های بیرونی (سازمان/شخص/شرکت/ارگان دولتی و…) با نوع `COUNTERPARTY_TYPES`، تلفن، ایمیل، نشانی.
- `LetterAttachment`: فایل پیوست روی دیسک با نام ذخیره‌شدهٔ امن؛ `LetterRecipient` (گیرندگان به/رونوشت/سری با `userId`/`unitId`/متن آزاد)؛ `LetterSignature` (امضاکنندگان با `role` از `SIGN_ROLES`، `status` pending/signed/rejected، `order`, `comment`, `signedAt`)؛ `LetterWorkflowStep` (مراحل با `action` از `WORKFLOW_ACTIONS`، `status` pending/active/done/skipped/rejected، `userId`/`unitId`)؛ `LetterReferral` (ارجاع به کاربر/واحد با `status` از `REFERRAL_STATUSES`، اولویت، مهلت، نتیجه)؛ `LetterFollowUp` (پیگیری با `dueDate`, `done`)؛ `LetterEvent` (خط زمانی اقدامات، `type` از `EVENT_TYPE_LABEL`)؛ `LetterNote` (یادداشت داخلی)؛ `LetterTemplate` (قالب با متغیرهای `TEMPLATE_VARIABLES`)؛ `LetterSequence` (شمارندهٔ اتمیک `key` → `value`).
- ثابت‌ها و برچسب‌ها در `nextjs/lib/letters.js`؛ منطق سرور در `nextjs/lib/lettersServer.js`: `lettersGuard`، `allocateNumbers`/`nextSequence`/`registerLetterTx` (شمارهٔ ثبت سالانه `1405/00001` و اندیکاتور `ص <کد واحد>/1405/0001`)، `makePublicCode`، `addLetterEvent`، `notifyLetterUsers` (اعلان درون‌سایتی؛ پیامک فقط برای کاربران دانشجو)، `canActFor`/`isUnitMember` (اقدام به نمایندگی کاربر یا واحد)، `cleanLetterFields`/`cleanRecipients`/`cleanSigners`/`cleanWorkflow`.

## APIهای مدیریتی (مجوز `letters`؛ مدیر/ادیتور یا همکار دارای مجوز)
همه در `nextjs/app/api/admin/letters/`؛ بدون نشست ⇒ ۴۰۱، بدون مجوز ⇒ ۴۰۳.
- `GET/POST /api/admin/letters` — فهرست با فیلتر/جست‌وجو/صفحه‌بندی و ساخت نامه (`kind`, `docType`, `subject`, `body`, `recipients`, `signatures`, `workflow`, `register:true` برای ثبت فوری با شماره‌گذاری).
- `GET/PATCH/DELETE /api/admin/letters/[id]` — جزئیات (همراه `viewer:{isFullManager, myPendingSignature, myActiveWorkflow, myOpenReferral}`)، ویرایش، حذف (فقط پیش‌نویس/لغوشده یا مدیر کامل).
- `POST /api/admin/letters/[id]/status` — تغییر وضعیت `{status, note?}` طبق نقشهٔ مجاز `TRANSITIONS`؛ اقدام‌های حساس (canceled/archived/answered/dispatched/registered) فقط مدیر کامل یا ثبت‌کننده؛ ورود به `pending_signature` نیازمند امضاکنندهٔ در انتظار است.
- `POST /api/admin/letters/[id]/signatures` — تعیین امضاکنندگان `{signers:[{userId, role, title}]}` (ردیف‌های در انتظار جایگزین می‌شوند؛ امضاشده‌ها حفظ می‌شوند)؛ `PATCH /signatures/[signatureId]` — اقدام امضاکننده `{action:'sign'|'reject', comment}` (رد نیازمند دلیل؛ فقط امضاکننده یا مدیر کامل).
- `POST /api/admin/letters/[id]/workflow` — افزودن مرحله `{title, action, userId, unitId}`؛ `PATCH /workflow/[stepId]` — `{status:'done'|... , comment, title}`.
- `POST /api/admin/letters/[id]/referrals` — ارجاع `{toUserId, toUnitId, note, priority, dueDate}`؛ `PATCH /referrals/[referralId]` — `{status, result, dueDate, note}`.
- `POST /api/admin/letters/[id]/followups` — پیگیری `{title, note, dueDate (YYYY-MM-DD), userId}`؛ `PATCH /followups/[followupId]` — `{done, dueDate, title, note, userId}`.
- `POST/DELETE /api/admin/letters/[id]/notes` — یادداشت `{body}` و حذف با `?noteId=`.
- `POST /api/admin/letters/[id]/reply` — ساخت پاسخ‌نامهٔ پیش‌نویس/ثبت‌شده با `inReplyToId`، طرفین جابه‌جا و واحد مبدأ/مقصد معکوس.
- `POST /api/admin/letters/upload` (multipart: `letterId`, `file`) و `GET/DELETE /api/admin/letters/attachments/[id]`.
- `GET /api/admin/letters/units` (+`[id]` PATCH/DELETE)، `counterparties` (+`[id]`)، `templates` (+`[id]`) — CRUD پایه‌ها (پاسخ ساخت `{ok, item}` با ۲۰۱).
- `GET /api/admin/letters/staff` — فهرست کاربران/واحدها برای انتخاب‌گرها؛ `GET /api/admin/letters/reports` — آمار؛ `GET /reports/export` — خروجی CSV.

## رابط کاربری و دسترسی
- صفحات زیر `/dashboard/admin/letters`: فهرست (`page.js` + `components/LettersList.js`)، نامهٔ جدید (`new`)، جزئیات (`[id]` + `LetterDetail.js`)، ویرایش (`[id]/edit` + `LetterForm.js`)، چاپ (`[id]/print` + `PrintButton.js`)، تنظیمات (`settings` + `LettersSettings.js`)، گزارش‌ها (`reports` + `LettersReports.js`).
- چاپ سرور-رندرشده با سربرگ و امضاها (کلاس‌های `.letter-print__*` و `@media print`)؛ محتوای سربرگ از گروه تنظیمات سایت `letters` در `lib/siteContent.js` (`letters.orgName`, `letters.orgUnitLine`, `letters.address`, `letters.phone`, `letters.email` و…).
- کلید مجوز `letters` در `lib/staffPermissions.js` (گروه نامه‌نگاری؛ `ADMIN_SEGMENTS.letters='letters'`, در `UPLOAD_PERMISSIONS`)، آیتم منو در `components/DashboardNav.js`؛ استایل‌های `.letters-*` در `app/globals.css`؛ انتخاب تاریخ شمسی با `ShamsiDateField` (مقدار دخیره/ارسال ISO میلادی `YYYY-MM-DD`).

## منابع کد
- `nextjs/lib/letters.js`, `nextjs/lib/lettersServer.js`
- `nextjs/app/api/admin/letters/**`
- `nextjs/app/dashboard/admin/letters/**`, `nextjs/components/Letter*.js`, `nextjs/components/PrintButton.js`
