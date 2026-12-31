import {
  contentCalendarGuard,
  prisma,
  cleanItemFields,
} from '@/lib/contentCalendarServer';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

function mapItem(row) {
  return {
    id: row.id,
    title: row.title,
    platform: row.platform,
    format: row.format,
    pillar: row.pillar,
    status: row.status,
    scheduledDate: row.scheduledDate,
    scheduledTime: row.scheduledTime,
    notes: row.notes,
    goalId: row.goalId,
    ownerId: row.ownerId,
    ownerName: row.ownerName,
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ایجاد یک محتوای زمان‌بندی‌شده در تقویم.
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

  const { data, error } = cleanItemFields(body, { partial: false });
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  if (data.goalId) {
    const goal = await prisma.contentGoal.findUnique({ where: { id: data.goalId }, select: { id: true } });
    if (!goal) return Response.json({ ok: false, error: 'هدف انتخاب‌شده پیدا نشد.' }, { status: 400 });
  } else if (Object.prototype.hasOwnProperty.call(body, 'goalId')) {
    data.goalId = null;
  }

  // اگر مسئول از میان کارکنان انتخاب شده ولی نامش نیامده، نامش را از حساب کاربر می‌گیریم.
  if (data.ownerId && !data.ownerName) {
    const owner = await prisma.user.findUnique({
      where: { id: data.ownerId },
      select: { displayName: true, username: true, phone: true },
    });
    if (owner) data.ownerName = owner.displayName || owner.username || owner.phone || null;
  }

  const created = await prisma.contentPlanItem.create({
    data: { ...data, createdById: user.id },
    select: {
      id: true, title: true, platform: true, format: true, pillar: true, status: true,
      scheduledDate: true, scheduledTime: true, notes: true, goalId: true,
      ownerId: true, ownerName: true, createdById: true, createdAt: true, updatedAt: true,
    },
  });

  await logAction(user, {
    action: 'content-calendar.item.create',
    targetType: 'contentPlanItem',
    targetId: created.id,
    summary: `افزودن محتوای «${created.title}» به تقویم ${created.scheduledDate}`,
  });

  return Response.json({ ok: true, item: mapItem(created) }, { status: 201 });
}
