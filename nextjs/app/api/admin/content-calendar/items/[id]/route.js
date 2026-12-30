import {
  contentCalendarGuard,
  prisma,
  cleanItemFields,
} from '@/lib/contentCalendarServer';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

const SELECT = {
  id: true, title: true, platform: true, format: true, pillar: true, status: true,
  scheduledDate: true, scheduledTime: true, notes: true, goalId: true,
  ownerId: true, ownerName: true, createdById: true, createdAt: true, updatedAt: true,
};

// ویرایش جزئی یک آیتم تقویم؛ فقط فیلدهای فرستاده‌شده تغییر می‌کنند.
export async function PATCH(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentPlanItem.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!existing) return Response.json({ ok: false, error: 'آیتم پیدا نشد.' }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }

  const { data, error } = cleanItemFields(body, { partial: true });
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  if (Object.prototype.hasOwnProperty.call(body, 'goalId')) {
    if (data.goalId) {
      const goal = await prisma.contentGoal.findUnique({ where: { id: data.goalId }, select: { id: true } });
      if (!goal) return Response.json({ ok: false, error: 'هدف انتخاب‌شده پیدا نشد.' }, { status: 400 });
    } else {
      data.goalId = null;
    }
  }

  if (data.ownerId && !data.ownerName) {
    const owner = await prisma.user.findUnique({
      where: { id: data.ownerId },
      select: { displayName: true, username: true, phone: true },
    });
    if (owner) data.ownerName = owner.displayName || owner.username || owner.phone || null;
  }

  const updated = await prisma.contentPlanItem.update({
    where: { id },
    data,
    select: SELECT,
  });

  await logAction(user, {
    action: 'content-calendar.item.update',
    targetType: 'contentPlanItem',
    targetId: id,
    summary: `ویرایش محتوای «${updated.title}» در تقویم`,
  });

  return Response.json({ ok: true, item: updated });
}

// حذف یک آیتم تقویم.
export async function DELETE(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentPlanItem.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!existing) return Response.json({ ok: false, error: 'آیتم پیدا نشد.' }, { status: 404 });

  await prisma.contentPlanItem.delete({ where: { id } });

  await logAction(user, {
    action: 'content-calendar.item.delete',
    targetType: 'contentPlanItem',
    targetId: id,
    summary: `حذف محتوای «${existing.title}» از تقویم`,
  });

  return Response.json({ ok: true });
}
