import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { responsesCsv } from '@/lib/forms';
import { siteUrl } from '@/lib/siteUrl';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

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
  });

  if (new URL(request.url).searchParams.get('format') === 'csv') {
    const csv = responsesCsv(Array.isArray(form.fields) ? form.fields : [], rows, { site: await siteUrl() });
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
    })),
  });
}

// علامت‌گذاری همهٔ پاسخ‌ها به‌عنوان خوانده‌شده.
export async function PATCH(_request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  await prisma.formResponse.updateMany({ where: { formId: id, isRead: false }, data: { isRead: true } });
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
