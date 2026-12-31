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

// ویرایش جزئی یک هدف.
export async function PATCH(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentGoal.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!existing) return Response.json({ ok: false, error: 'هدف پیدا نشد.' }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }

  const { data, error } = cleanGoalFields(body, { partial: true });
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  if (data.ownerId && !data.ownerName) {
    const owner = await prisma.user.findUnique({
      where: { id: data.ownerId },
      select: { displayName: true, username: true, phone: true },
    });
    if (owner) data.ownerName = owner.displayName || owner.username || owner.phone || null;
  }

  const updated = await prisma.contentGoal.update({
    where: { id },
    data,
    select: GOAL_SELECT,
  });

  await logAction(user, {
    action: 'content-calendar.goal.update',
    targetType: 'contentGoal',
    targetId: id,
    summary: `ویرایش هدف محتوا «${updated.title}»`,
  });

  return Response.json({ ok: true, goal: updated });
}

// حذف یک هدف؛ آیتم‌های تقویم به آن هدف متصل‌اند، با حذف هدف فقط اتصالشان قطع می‌شود.
export async function DELETE(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentGoal.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!existing) return Response.json({ ok: false, error: 'هدف پیدا نشد.' }, { status: 404 });

  await prisma.contentGoal.delete({ where: { id } });

  await logAction(user, {
    action: 'content-calendar.goal.delete',
    targetType: 'contentGoal',
    targetId: id,
    summary: `حذف هدف محتوا «${existing.title}»`,
  });

  return Response.json({ ok: true });
}
