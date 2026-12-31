import {
  contentCalendarGuard,
  contentCalendarStaff,
  prisma,
  isDateKey,
} from '@/lib/contentCalendarServer';
import { tehranDateKey } from '@/lib/letters';

export const runtime = 'nodejs';

// دریافت کل داده‌های تقویم محتوا: آیتم‌ها (با فیلتر اختیاری بازهٔ تاریخ)، اهداف،
// فهرست مسئولان و آمار خلاصه.
export async function GET(request) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  const where = {};
  if (from && isDateKey(from)) where.scheduledDate = { ...(where.scheduledDate || {}), gte: from };
  if (to && isDateKey(to)) where.scheduledDate = { ...(where.scheduledDate || {}), lte: to };

  const [items, goals, missions, staff] = await Promise.all([
    prisma.contentPlanItem.findMany({
      where,
      orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }, { createdAt: 'asc' }],
      take: 2000,
      select: {
        id: true, title: true, platform: true, format: true, pillar: true, status: true,
        scheduledDate: true, scheduledTime: true, notes: true, goalId: true,
        ownerId: true, ownerName: true, createdById: true, createdAt: true, updatedAt: true,
      },
    }),
    prisma.contentGoal.findMany({
      orderBy: [{ done: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true, title: true, mission: true, responsibilities: true,
        ownerId: true, ownerName: true, category: true, period: true, priority: true,
        metric: true, targetValue: true, dueDate: true, done: true, doneAt: true,
        doneById: true, doneByName: true, sortOrder: true, createdAt: true, updatedAt: true,
      },
    }),
    prisma.contentMission.findMany({
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 2000,
      select: {
        id: true, kind: true, title: true, description: true,
        assigneeId: true, assigneeName: true, status: true, priority: true, dueDate: true,
        doneAt: true, doneById: true, doneByName: true, createdById: true,
        createdAt: true, updatedAt: true,
      },
    }),
    contentCalendarStaff(),
  ]);

  const today = tehranDateKey();
  const byStatus = {};
  let published = 0;
  let upcoming = 0;
  let overdue = 0;
  for (const item of items) {
    byStatus[item.status] = (byStatus[item.status] || 0) + 1;
    if (item.status === 'published') published += 1;
    else if (item.status !== 'cancelled') {
      if (item.scheduledDate >= today) upcoming += 1;
      if (item.scheduledDate < today && item.status !== 'ready') overdue += 1;
    }
  }
  const goalsDone = goals.filter((goal) => goal.done).length;
  const missionsDone = missions.filter((m) => m.status === 'done').length;
  const missionsOpen = missions.filter((m) => m.status === 'open' || m.status === 'in_progress').length;

  return Response.json({
    ok: true,
    today,
    items,
    goals,
    missions,
    staff,
    stats: {
      goalsTotal: goals.length,
      goalsDone,
      goalsOpen: goals.length - goalsDone,
      missionsTotal: missions.length,
      missionsDone,
      missionsOpen,
      itemsTotal: items.length,
      published,
      upcoming,
      overdue,
      byStatus,
    },
  });
}
