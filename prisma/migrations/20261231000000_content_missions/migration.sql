-- مأموریت‌ها و یادداشت‌های تقویم محتوا: تعیین مأموریت برای هر کارمند و ثبت یادداشت.
-- روی سرور این تغییر با `npx prisma db push` هم اعمال می‌شود؛ این فایل برای ثبت
-- تاریخچهٔ اسکیما و هم‌خوانی با `prisma migrate deploy` است.

CREATE TABLE "ContentMission" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'mission',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assigneeId" TEXT,
    "assigneeName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "dueDate" TEXT,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "doneByName" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentMission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContentMission_kind_status_dueDate_idx" ON "ContentMission"("kind", "status", "dueDate");
CREATE INDEX "ContentMission_assigneeId_status_idx" ON "ContentMission"("assigneeId", "status");
CREATE INDEX "ContentMission_dueDate_idx" ON "ContentMission"("dueDate");
