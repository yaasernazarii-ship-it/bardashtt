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

function authorName(user) {
  return String(user.displayName || user.username || 'کارشناس').slice(0, 120);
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

// فهرست گزارش‌های یک تماس
export async function GET(_request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const call = await prisma.telefonchyCall.findUnique({ where: { id }, select: { id: true } });
  if (!call) return Response.json({ ok: false, error: 'این تماس پیدا نشد.' }, { status: 404 });

  const reports = await prisma.telefonchyCallReport.findMany({
    where: { callId: id },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return Response.json({ ok: true, reports: reports.map(mapReport) });
}

// ثبت گزارش تازه برای یک تماس. بدنه: { result, note, nextFollowUpOn }
// نوع گزارش خودکار است: اولین گزارش «تماس» و بعدی‌ها «پیگیری» می‌شوند.
export async function POST(request, { params }) {
  const { user, error } = await guard();
  if (error) return error;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = sanitizeCallInput(body);
  if (parsed.error) return Response.json({ ok: false, error: parsed.error }, { status: 400 });

  const call = await prisma.telefonchyCall.findUnique({ where: { id }, select: { id: true } });
  if (!call) return Response.json({ ok: false, error: 'این تماس پیدا نشد.' }, { status: 404 });

  const existing = await prisma.telefonchyCallReport.count({ where: { callId: id } });
  const kind = existing === 0 ? 'call' : 'followup';

  const created = await prisma.telefonchyCallReport.create({
    data: {
      callId: id,
      kind,
      result: parsed.value.result,
      note: parsed.value.note,
      nextFollowUpOn: parsed.value.nextFollowUpOn,
      authorId: user.id,
      authorName: authorName(user),
    },
  });

  return Response.json({ ok: true, report: mapReport(created), summary: callSummary(created) });
}
