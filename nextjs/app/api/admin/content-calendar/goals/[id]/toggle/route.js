import {
  contentCalendarGuard,
  prisma,
  actorName,
} from '@/lib/contentCalendarServer';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

const GOAL_SELECT = {
  id: true, title: true, mission: true, responsibilities: true,
  ownerId: true, ownerName: true, category: true, period: true, priority: true,
  metric: true, targetValue: true, dueDate: true, done: true, doneAt: true,
  doneById: true, doneByName: true, sortOrder: true, createdAt: true, updatedAt: true,
};

// تیک زدن یا برداشتن تیک «هدف محقق شد».
// بدنه: { done: true | false }؛ اگر نیامد، وضعیت فعلی برعکس می‌شود.
export async function POST(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentGoal.findUnique({ where: { id }, select: { id: true, title: true, done: true } });
  if (!existing) return Response.json({ ok: false, error: 'هدف پیدا نشد.' }, { status: 404 });

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const done = typeof body?.done === 'boolean' ? body.done : !existing.done;

  const updated = await prisma.contentGoal.update({
    where: { id },
    data: done
      ? { done: true, doneAt: new Date(), doneById: user.id, doneByName: actorName(user) || null }
      : { done: false, doneAt: null, doneById: null, doneByName: null },
    select: GOAL_SELECT,
  });

  await logAction(user, {
    action: done ? 'content-calendar.goal.done' : 'content-calendar.goal.reopen',
    targetType: 'contentGoal',
    targetId: id,
    summary: done ? `رسیدن به هدف محتوا «${existing.title}» تیک خورد` : `تیک هدف محتوا «${existing.title}» برداشته شد`,
  });

  // تعداد آیتم‌های متصل به این هدف برای نمایش پیشرفت در کارت هدف.
  const itemCount = await prisma.contentPlanItem.count({ where: { goalId: id } });

  return Response.json({ ok: true, goal: updated, itemCount });
}
