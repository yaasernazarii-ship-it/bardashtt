import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { sanitizeCallInput, callSummary } from '@/lib/formCalls';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

function authorName(user) {
  return String(user.displayName || user.username || 'کارشناس').slice(0, 120);
}

function mapCall(c) {
  return {
    id: c.id,
    kind: c.kind,
    result: c.result,
    note: c.note,
    nextFollowUpOn: c.nextFollowUpOn || null,
    authorName: c.authorName || '',
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

// فهرست گزارش‌های تماس یک ثبت‌نام: ?responseId=...
export async function GET(request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const responseId = new URL(request.url).searchParams.get('responseId');
  if (!responseId) return Response.json({ ok: false, error: 'ثبت‌نام مشخص نشده است.' }, { status: 400 });

  const belongs = await prisma.formResponse.findFirst({
    where: { id: responseId, formId: id },
    select: { id: true },
  });
  if (!belongs) return Response.json({ ok: false, error: 'این ثبت‌نام در این فرم پیدا نشد.' }, { status: 404 });

  const calls = await prisma.formResponseCall.findMany({
    where: { responseId },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return Response.json({ ok: true, calls: calls.map(mapCall) });
}

// ثبت گزارش تازه. بدنه: { responseId, result, note, nextFollowUpOn }
// نوع گزارش خودکار است: اولین گزارش «تماس» و بعدی‌ها «پیگیری» می‌شوند.
export async function POST(request, { params }) {
  const { user, error } = await guard();
  if (error) return error;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const responseId = String(body?.responseId ?? '');
  if (!responseId) return Response.json({ ok: false, error: 'ثبت‌نام مشخص نشده است.' }, { status: 400 });

  const parsed = sanitizeCallInput(body);
  if (parsed.error) return Response.json({ ok: false, error: parsed.error }, { status: 400 });

  const belongs = await prisma.formResponse.findFirst({
    where: { id: responseId, formId: id },
    select: { id: true },
  });
  if (!belongs) return Response.json({ ok: false, error: 'این ثبت‌نام در این فرم پیدا نشد.' }, { status: 404 });

  const existing = await prisma.formResponseCall.count({ where: { responseId } });
  const kind = existing === 0 ? 'call' : 'followup';

  const created = await prisma.formResponseCall.create({
    data: {
      responseId,
      kind,
      result: parsed.value.result,
      note: parsed.value.note,
      nextFollowUpOn: parsed.value.nextFollowUpOn,
      authorId: user.id,
      authorName: authorName(user),
    },
  });

  // گزارش جدید یعنی پرونده بررسی شده؛ اگر پاسخ «تازه» بود همان لحظه خوانده‌شده ثبت می‌شود.
  await prisma.formResponse.updateMany({ where: { id: responseId, isRead: false }, data: { isRead: true } });

  return Response.json({ ok: true, call: mapCall(created), summary: callSummary(created) });
}
