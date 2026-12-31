import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { responsesCsv } from '@/lib/forms';
import { siteUrl } from '@/lib/siteUrl';
import { callSummary } from '@/lib/formCalls';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

// آخرین گزارش تماس هر ثبت‌نام؛ برای وضعیت «در انتظار پیگیری» در فهرست و خروجی اکسل.
const latestCallSelect = {
  orderBy: { createdAt: 'desc' },
  take: 1,
  select: { kind: true, result: true, nextFollowUpOn: true, createdAt: true },
};

// فهرست پاسخ‌ها؛ با ?format=csv خروجی اکسل.
export async function GET(request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const form = await prisma.form.findUnique({ where: { id }, select: { id: true, title: true, fields: true } });
  if (!form) return Response.json({ ok: false, error: 'فرم پیدا نشد.' }, { status: 404 });

  const rows = await prisma.formResponse.findMany({
    where: { formId: id },
    orderBy: { createdAt: 'desc' },
    take: 2000,
    include: { calls: latestCallSelect },
  });

  if (new URL(request.url).searchParams.get('format') === 'csv') {
    const calls = new Map(rows.map((r) => [r.id, r.calls?.[0] || null]));
    const csv = responsesCsv(Array.isArray(form.fields) ? form.fields : [], rows, { site: await siteUrl(), calls });
    const filename = `form-${form.id}.csv`;
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return Response.json({
    ok: true,
    responses: rows.map((r) => ({
      id: r.id,
      data: r.data,
      isRead: r.isRead,
      paymentStatus: r.paymentStatus,
      paymentAmount: r.paymentAmount,
      createdAt: r.createdAt.toISOString(),
      call: callSummary(r.calls?.[0] || null),
    })),
  });
}

// علامت‌گذاری پاسخ‌ها به‌عنوان خوانده‌شده.
// بدون بدنه: همهٔ پاسخ‌های این فرم. با { responseId }: فقط همان پاسخ.
export async function PATCH(request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const responseId = body && body.responseId ? String(body.responseId) : '';

  if (responseId) {
    await prisma.formResponse.updateMany({ where: { formId: id, id: responseId, isRead: false }, data: { isRead: true } });
  } else {
    await prisma.formResponse.updateMany({ where: { formId: id, isRead: false }, data: { isRead: true } });
  }
  return Response.json({ ok: true });
}

// حذف یک پاسخ با ?responseId=...
export async function DELETE(request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const responseId = new URL(request.url).searchParams.get('responseId');
  if (!responseId) return Response.json({ ok: false, error: 'پاسخ مشخص نشده است.' }, { status: 400 });

  const removed = await prisma.formResponse.deleteMany({ where: { id: responseId, formId: id } });
  if (removed.count === 0) return Response.json({ ok: false, error: 'پاسخ پیدا نشد.' }, { status: 404 });
  return Response.json({ ok: true });
}
