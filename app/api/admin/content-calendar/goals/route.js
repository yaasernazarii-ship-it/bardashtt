import {
  contentCalendarGuard,
  prisma,
  cleanGoalFields,
} from '@/lib/contentCalendarServer';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

const GOAL_SELECT = {
  id: true, title: true, mission: true, responsibilities: true,
  ownerId: true, ownerName: true, category: true, period: true, priority: true,
  metric: true, targetValue: true, dueDate: true, done: true, doneAt: true,
  doneById: true, doneByName: true, sortOrder: true, createdAt: true, updatedAt: true,
};

// ایجاد هدف جدید در تقویم محتوا (مأموریت، مسئولیت‌ها، مسئول و شاخص سنجش).
export async function POST(request) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }

  const { data, error } = cleanGoalFields(body, { partial: false });
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  if (data.ownerId && !data.ownerName) {
    const owner = await prisma.user.findUnique({
      where: { id: data.ownerId },
      select: { displayName: true, username: true, phone: true },
    });
    if (owner) data.ownerName = owner.displayName || owner.username || owner.phone || null;
  }

  if (!Object.prototype.hasOwnProperty.call(body, 'sortOrder')) {
    const last = await prisma.contentGoal.findFirst({ orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
    data.sortOrder = (last?.sortOrder ?? 0) + 1;
  }

  const created = await prisma.contentGoal.create({
    data: { ...data, createdById: user.id },
    select: GOAL_SELECT,
  });

  await logAction(user, {
    action: 'content-calendar.goal.create',
    targetType: 'contentGoal',
    targetId: created.id,
    summary: `ایجاد هدف محتوا «${created.title}»`,
  });

  return Response.json({ ok: true, goal: created }, { status: 201 });
}
