import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { normalizeSlug, sanitizeFields, sanitizePayment, sanitizeImageUrl } from '@/lib/forms';

// خواندن، ویرایش و حذف یک فرم.
async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

export async function GET(_request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const form = await prisma.form.findUnique({
    where: { id },
    include: { _count: { select: { responses: true } } },
  });
  if (!form) return Response.json({ ok: false, error: 'فرم پیدا نشد.' }, { status: 404 });

  return Response.json({
    ok: true,
    form: {
      id: form.id,
      slug: form.slug,
      title: form.title,
      description: form.description,
      status: form.status,
      fields: form.fields,
      submitText: form.submitText,
      successText: form.successText,
      notifyBale: form.notifyBale,
      posterImage: form.posterImage,
      smsToRespondent: form.smsToRespondent,
      smsWorkshop: form.smsWorkshop,
      paymentEnabled: form.paymentEnabled,
      paymentAmount: form.paymentAmount,
      paymentTitle: form.paymentTitle,
      paymentOptional: form.paymentOptional,
      paymentInstallments: form.paymentInstallments,
      paymentIntervalDays: form.paymentIntervalDays,
      updatedAt: form.updatedAt.toISOString(),
      responses: form._count.responses,
    },
  });
}

export async function PUT(request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  const body = await request.json().catch(() => ({}));
  const current = await prisma.form.findUnique({ where: { id }, select: { id: true } });
  if (!current) return Response.json({ ok: false, error: 'فرم پیدا نشد.' }, { status: 404 });

  const title = String(body?.title ?? '').trim().slice(0, 200);
  if (title.length < 2) return Response.json({ ok: false, error: 'عنوان فرم را بنویسید.' }, { status: 400 });

  const slug = normalizeSlug(body?.slug);
  if (!slug) return Response.json({ ok: false, error: 'آدرس فرم فقط حروف انگلیسی کوچک، رقم و خط تیره، بین ۳ تا ۴۸ کاراکتر.' }, { status: 400 });

  const fields = sanitizeFields(body?.fields);
  if (!fields) return Response.json({ ok: false, error: 'یکی از فیلدها نامعتبر است؛ برچسب و گزینه‌ها را بررسی کنید.' }, { status: 400 });

  const payment = sanitizePayment(body);
  if (body?.paymentEnabled === true && !payment.paymentEnabled) {
    return Response.json({ ok: false, error: 'برای پرداخت، مبلغ را به تومان و بزرگ‌تر از ۱۰۰۰ وارد کنید.' }, { status: 400 });
  }

  const status = ['draft', 'published', 'closed'].includes(body?.status) ? body.status : 'draft';
  if (status === 'published' && fields.length === 0) {
    return Response.json({ ok: false, error: 'فرم بدون فیلد منتشر نمی‌شود؛ اول حداقل یک فیلد اضافه کنید.' }, { status: 400 });
  }

  try {
    const form = await prisma.form.update({
      where: { id },
      data: {
        title,
        slug,
        status,
        fields,
        description: String(body?.description ?? '').trim().slice(0, 2000),
        submitText: String(body?.submitText ?? '').trim().slice(0, 80) || 'ارسال فرم',
        successText: String(body?.successText ?? '').trim().slice(0, 500) || 'پاسخ شما ثبت شد. ممنون!',
        notifyBale: body?.notifyBale !== false,
        posterImage: sanitizeImageUrl(body?.posterImage),
        smsToRespondent: body?.smsToRespondent === true,
        smsWorkshop: String(body?.smsWorkshop ?? '').trim().slice(0, 120) || null,
        ...payment,
      },
    });
    return Response.json({ ok: true, form: { id: form.id, slug: form.slug, status: form.status } });
  } catch {
    return Response.json({ ok: false, error: 'این آدرس قبلاً برای فرم دیگری استفاده شده است.' }, { status: 400 });
  }
}

export async function DELETE(_request, { params }) {
  const { error } = await guard();
  if (error) return error;
  const { id } = await params;

  try {
    await prisma.form.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: 'فرم پیدا نشد.' }, { status: 404 });
  }
}
