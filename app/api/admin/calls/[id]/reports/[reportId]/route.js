import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import { sanitizeCallInput, callSummary } from '@/lib/formCalls';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'calls')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

function mapReport(c) {
  return {
    id: c.id,
    callId: c.callId,
    kind: c.kind,
    result: c.result,
    note: c.note,
    nextFollowUpOn: c.nextFollowUpOn || null,
    authorName: c.authorName || '',
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

// ویرایش متن/نتیجه/تاریخ پیگیری یک گزارش. نوع گزارش (تماس/پیگیری) تغییر نمی‌کند.
export async function PATCH(request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id, reportId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = sanitizeCallInput(body);
  if (parsed.error) return Response.json({ ok: false, error: parsed.error }, { status: 400 });

  const existing = await prisma.telefonchyCallReport.findFirst({
    where: { id: reportId, callId: id },
    select: { id: true },
  });
  if (!existing) return Response.json({ ok: false, error: 'این گزارش پیدا نشد.' }, { status: 404 });

  const updated = await prisma.telefonchyCallReport.update({
    where: { id: reportId },
    data: {
      result: parsed.value.result,
      note: parsed.value.note,
      nextFollowUpOn: parsed.value.nextFollowUpOn,
    },
  });

  return Response.json({ ok: true, report: mapReport(updated), summary: callSummary(updated) });
}

// حذف یک گزارش (خودِ تماس حذف نمی‌شود).
export async function DELETE(_request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id, reportId } = await params;

  const removed = await prisma.telefonchyCallReport.deleteMany({
    where: { id: reportId, callId: id },
  });
  if (removed.count === 0) return Response.json({ ok: false, error: 'این گزارش پیدا نشد.' }, { status: 404 });
  return Response.json({ ok: true });
}
