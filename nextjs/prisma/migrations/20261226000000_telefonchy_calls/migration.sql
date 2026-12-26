-- تماس تلفنچی (تلفن گویا): وب‌هوک رویداد تماس، رویداد خام هر تماس و تنظیمات اتصال.
-- روی سرور این تغییر با `npx prisma db push` هم اعمال می‌شود؛ این فایل برای ثبت
-- تاریخچهٔ اسکیما و هم‌خوانی با `prisma migrate deploy` است.

CREATE TABLE "TelefonchyCall" (
    "id" TEXT NOT NULL,
    "cuid" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL DEFAULT '',
    "direction" TEXT NOT NULL DEFAULT 'incoming',
    "src" TEXT NOT NULL DEFAULT '',
    "dest" TEXT NOT NULL DEFAULT '',
    "customerPhone" TEXT,
    "trunkNumber" TEXT NOT NULL DEFAULT '',
    "trunkName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'ringing',
    "occurredAt" TIMESTAMP(3),
    "firstEventAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastEventAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hangupAt" TIMESTAMP(3),
    "eventsCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelefonchyCall_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TelefonchyCallEvent" (
    "id" TEXT NOT NULL,
    "callId" TEXT NOT NULL,
    "event" TEXT NOT NULL DEFAULT 'ringing',
    "type" TEXT NOT NULL DEFAULT 'incoming',
    "src" TEXT NOT NULL DEFAULT '',
    "dest" TEXT NOT NULL DEFAULT '',
    "occurredAt" TIMESTAMP(3),
    "payload" JSONB NOT NULL DEFAULT '{}',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelefonchyCallEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TelefonchyConfig" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL DEFAULT '',
    "serviceId" TEXT NOT NULL DEFAULT '',
    "exten" TEXT NOT NULL DEFAULT '',
    "services" JSONB NOT NULL DEFAULT '[]',
    "updatedById" TEXT,
    "updatedByName" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelefonchyConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TelefonchyCall_cuid_key" ON "TelefonchyCall"("cuid");
CREATE INDEX "TelefonchyCall_customerPhone_createdAt_idx" ON "TelefonchyCall"("customerPhone", "createdAt");
CREATE INDEX "TelefonchyCall_createdAt_idx" ON "TelefonchyCall"("createdAt");
CREATE INDEX "TelefonchyCall_status_lastEventAt_idx" ON "TelefonchyCall"("status", "lastEventAt");

CREATE INDEX "TelefonchyCallEvent_callId_receivedAt_idx" ON "TelefonchyCallEvent"("callId", "receivedAt");
CREATE INDEX "TelefonchyCallEvent_receivedAt_idx" ON "TelefonchyCallEvent"("receivedAt");

ALTER TABLE "TelefonchyCallEvent" ADD CONSTRAINT "TelefonchyCallEvent_callId_fkey"
    FOREIGN KEY ("callId") REFERENCES "TelefonchyCall"("id") ON DELETE CASCADE ON UPDATE CASCADE;
