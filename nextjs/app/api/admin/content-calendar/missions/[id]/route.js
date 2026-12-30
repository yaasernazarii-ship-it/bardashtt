import {
  contentCalendarGuard,
  prisma,
  cleanMissionFields,
  actorName,
} from '@/lib/contentCalendarServer';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

const MISSION_SELECT = {
  id: true, kind: true, title: true, description: true,
  assigneeId: true, assigneeName: true, status: true, priority: true, dueDate: true,
  doneAt: true, doneById: true, doneByName: true, createdById: true,
  createdAt: true, updatedAt: true,
};

// ویرایش جزئی یک مأموریت یا یادداشت.
export async function PATCH(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentMission.findUnique({
    where: { id },
    select: { id: true, title: true, status: true },
  });
  if (!existing) return Response.json({ ok: false, error: 'مأموریت پیدا نشد.' }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }

  const { data, error } = cleanMissionFields(body, { partial: true });
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  if (data.assigneeId && !data.assigneeName) {
    const assignee = await prisma.user.findUnique({
      where: { id: data.assigneeId },
      select: { displayName: true, username: true, phone: true },
    });
    if (assignee) data.assigneeName = assignee.displayName || assignee.username || assignee.phone || null;
  }

  // ثبت زمان و فردِ انجام‌دهنده هنگام تغییر وضعیت به «انجام شد» و پاک کردنش هنگام برگشت.
  if (data.status && data.status !== existing.status) {
    if (data.status === 'done') {
      data.doneAt = new Date();
      data.doneById = user.id;
      data.doneByName = actorName(user) || null;
    } else {
      data.doneAt = null;
      data.doneById = null;
      data.doneByName = null;
    }
  }

  const updated = await prisma.contentMission.update({
    where: { id },
    data,
    select: MISSION_SELECT,
  });

  await logAction(user, {
    action: 'content-calendar.mission.update',
    targetType: 'contentMission',
    targetId: id,
    summary: `ویرایش مأموریت/یادداشت «${updated.title}»`,
  });

  return Response.json({ ok: true, mission: updated });
}

// حذف یک مأموریت یا یادداشت.
export async function DELETE(request, { params }) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;
  const { user } = g;

  const { id: rawId } = await params;
  const id = String(rawId || '');
  const existing = await prisma.contentMission.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!existing) return Response.json({ ok: false, error: 'مأموریت پیدا نشد.' }, { status: 404 });

  await prisma.contentMission.delete({ where: { id } });

  await logAction(user, {
    action: 'content-calendar.mission.delete',
    targetType: 'contentMission',
    targetId: id,
    summary: `حذف مأموریت/یادداشت «${existing.title}»`,
  });

  return Response.json({ ok: true });
}
