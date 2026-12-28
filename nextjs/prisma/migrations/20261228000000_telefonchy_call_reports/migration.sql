-- گزارش کارشناس از تماس‌های تلفنچی (ورودی و خروجی): هر تماس باید گزارش داشته باشد.
-- روی سرور این تغییر با `npx prisma db push` هم اعمال می‌شود؛ این فایل برای ثبت
-- تاریخچهٔ اسکیما و هم‌خوانی با `prisma migrate deploy` است.

CREATE TABLE "TelefonchyCallReport" (
    "id" TEXT NOT NULL,
    "callId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'call',
    "result" TEXT NOT NULL DEFAULT 'answered',
    "note" TEXT NOT NULL DEFAULT '',
    "nextFollowUpOn" TEXT,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelefonchyCallReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TelefonchyCallReport_callId_createdAt_idx" ON "TelefonchyCallReport"("callId", "createdAt");
CREATE INDEX "TelefonchyCallReport_nextFollowUpOn_idx" ON "TelefonchyCallReport"("nextFollowUpOn");

ALTER TABLE "TelefonchyCallReport" ADD CONSTRAINT "TelefonchyCallReport_callId_fkey"
    FOREIGN KEY ("callId") REFERENCES "TelefonchyCall"("id") ON DELETE CASCADE ON UPDATE CASCADE;
