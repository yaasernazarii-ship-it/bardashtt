-- تقویم تولید محتوای شبکه‌های اجتماعی و اهداف آن.
-- روی سرور این تغییر با `npx prisma db push` هم اعمال می‌شود؛ این فایل برای ثبت
-- تاریخچهٔ اسکیما و هم‌خوانی با `prisma migrate deploy` است.

CREATE TABLE "ContentGoal" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mission" TEXT,
    "responsibilities" TEXT,
    "ownerId" TEXT,
    "ownerName" TEXT,
    "category" TEXT,
    "period" TEXT NOT NULL DEFAULT 'ongoing',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "metric" TEXT,
    "targetValue" TEXT,
    "dueDate" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "doneByName" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentGoal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContentPlanItem" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'instagram',
    "format" TEXT NOT NULL DEFAULT 'post',
    "pillar" TEXT,
    "status" TEXT NOT NULL DEFAULT 'idea',
    "scheduledDate" TEXT NOT NULL,
    "scheduledTime" TEXT,
    "notes" TEXT,
    "goalId" TEXT,
    "ownerId" TEXT,
    "ownerName" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentPlanItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContentGoal_done_sortOrder_idx" ON "ContentGoal"("done", "sortOrder");
CREATE INDEX "ContentGoal_dueDate_idx" ON "ContentGoal"("dueDate");
CREATE INDEX "ContentPlanItem_scheduledDate_idx" ON "ContentPlanItem"("scheduledDate");
CREATE INDEX "ContentPlanItem_status_scheduledDate_idx" ON "ContentPlanItem"("status", "scheduledDate");
CREATE INDEX "ContentPlanItem_platform_scheduledDate_idx" ON "ContentPlanItem"("platform", "scheduledDate");
CREATE INDEX "ContentPlanItem_goalId_idx" ON "ContentPlanItem"("goalId");

ALTER TABLE "ContentPlanItem" ADD CONSTRAINT "ContentPlanItem_goalId_fkey"
    FOREIGN KEY ("goalId") REFERENCES "ContentGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
