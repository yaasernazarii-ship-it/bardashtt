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

// فهرست مأموریت‌ها و یادداشت‌های تقویم محتوا (با فیلتر اختیاری نوع/وضعیت/کارمند).
export async function GET(request) {
  const g = await contentCalendarGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get('kind');
  const status = searchParams.get('status');
  const assigneeId = searchParams.get('assigneeId');

  const where = {};
  if (kind && ['mission', 'note'].includes(kind)) where.kind = kind;
  if (status && ['open', 'in_progress', 'done', 'cancelled'].includes(status)) where.status = status;
  if (assigneeId) where.assigneeId = assigneeId;

  const missions = await prisma.contentMission.findMany({
    where,
    orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
    take: 2000,
    select: MISSION_SELECT,
  });

  return Response.json({ ok: true, missions });
}

// ایجاد مأموریت جدید برای کارمند یا ثبت یادداشت در تقویم محتوا.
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

  const { data, error } = cleanMissionFields(body, { partial: false });
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  // اگر کارمند از میان فهرست انتخاب شده ولی نامش نیامده، نامش را از حساب کاربر می‌گیریم.
  if (data.assigneeId && !data.assigneeName) {
    const assignee = await prisma.user.findUnique({
      where: { id: data.assigneeId },
      select: { displayName: true, username: true, phone: true },
    });
    if (assignee) data.assigneeName = assignee.displayName || assignee.username || assignee.phone || null;
  }

  if (data.status === 'done') {
    data.doneAt = new Date();
    data.doneById = user.id;
    data.doneByName = actorName(user) || null;
  }

  const created = await prisma.contentMission.create({
    data: { ...data, createdById: user.id },
    select: MISSION_SELECT,
  });

  await logAction(user, {
    action: 'content-calendar.mission.create',
    targetType: 'contentMission',
    targetId: created.id,
    summary: `${created.kind === 'note' ? 'ثبت یادداشت' : 'تعیین مأموریت'} «${created.title}»${created.assigneeName ? ` برای ${created.assigneeName}` : ''}`,
  });

  return Response.json({ ok: true, mission: created }, { status: 201 });
}
