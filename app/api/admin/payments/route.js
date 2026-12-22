import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { courseByKey } from '@/lib/courses';
import { responseName, responseMobile } from '@/lib/forms';
import { notifyPayment } from '@/lib/paymentNotify';
import { sendPurchaseSms, sendPaymentLinkSms } from '@/lib/purchaseSms';
import { siteUrl } from '@/lib/siteUrl';

function serialize(p) {
  return {
    ...p,
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const payments = await prisma.payment.findMany({
    orderBy: { createdAt: 'desc' },
    include: { user: { select: { id: true, displayName: true, phone: true, username: true, courseTitle: true } } },
  });

  // هنرجویانی که می‌توان برایشان پرداخت تعریف کرد.
  const students = await prisma.user.findMany({
    where: { role: 'student' },
    select: { id: true, displayName: true, phone: true, username: true, branch: true, courseTitle: true, graduated: true },
    orderBy: { createdAt: 'desc' },
  });

  // پرداخت‌های ثبت‌نام فرم‌ها (مثل شهریهٔ ورکشاپ) حساب کاربری ندارند و در Payment
  // نمی‌نشینند؛ وضعیتشان روی خودِ پاسخ فرم است. برای اینکه در بخش مالی دیده شوند،
  // این‌جا جدا خوانده و با همان شکل سبک برگردانده می‌شوند.
  const formRows = await prisma.formResponse.findMany({
    where: { paymentStatus: { not: 'none' } },
    orderBy: { createdAt: 'desc' },
    take: 500,
    include: {
      form: { select: { id: true, title: true, slug: true, fields: true } },
      installments: { orderBy: { number: 'asc' } },
    },
  });
  const formPayments = formRows.map((r) => {
    const fields = Array.isArray(r.form?.fields) ? r.form.fields : [];
    const data = r.data && typeof r.data === 'object' ? r.data : {};
    return {
      id: r.id,
      formId: r.formId,
      formTitle: r.form?.title || 'فرم',
      formSlug: r.form?.slug || '',
      name: responseName(fields, data) || '—',
      phone: responseMobile(fields, data) || '',
      amount: r.paymentAmount || 0,
      status: r.paymentStatus,
      refId: r.gatewayRefId || '',
      paidAt: r.paidAt ? r.paidAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      // خلاصهٔ اقساط برای نمایش مانده در بخش مالی.
      installments: r.installments.length
        ? {
          count: r.installments.length,
          paidCount: r.installments.filter((i) => i.status === 'paid').length,
          paidSum: r.installments.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.amount, 0),
          total: r.installments.reduce((sum, i) => sum + i.amount, 0),
          nextDue: (r.installments.find((i) => i.status !== 'paid') || {}).dueDate || null,
        }
        : null,
    };
  });

  return Response.json({ ok: true, payments: payments.map(serialize), students, formPayments });
}

export async function POST(request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  try {
    const b = await request.json();
    // پشتیبانی از انتخابِ چند هنرجو (userIds) و نیز حالتِ تکیِ قدیمی (userId).
    const rawIds = Array.isArray(b.userIds) ? b.userIds : (b.userId ? [b.userId] : []);
    const userIds = [...new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean))];
    const title = String(b.title || '').trim().slice(0, 160);
    const amount = parseInt(b.amount, 10);

    if (userIds.length === 0) return Response.json({ ok: false, error: 'حداقل یک هنرجو را انتخاب کنید.' }, { status: 400 });
    if (!title) return Response.json({ ok: false, error: 'بابتِ پرداخت (دلیل) را بنویسید.' }, { status: 400 });
    if (Number.isNaN(amount) || amount < 1000 || amount > 1_000_000_000) {
      return Response.json({ ok: false, error: 'مبلغ نامعتبر است (به تومان وارد کنید).' }, { status: 400 });
    }

    // فقط هنرجویانِ معتبر را نگه می‌داریم.
    const targets = await prisma.user.findMany({
      where: { id: { in: userIds }, role: 'student' },
      select: { id: true, phone: true, displayName: true },
    });
    if (targets.length === 0) {
      return Response.json({ ok: false, error: 'هنرجوی معتبری انتخاب نشده است.' }, { status: 400 });
    }

    // اگر به یکی از ۵ دوره وصل باشد؛ در غیر این صورت پرداختِ جدا (افیش/متفرقه).
    const course = b.courseKey ? courseByKey(String(b.courseKey)) : null;

    // وضعیت هنگام ثبت: «دریافت‌شده» یعنی پول همین حالا گرفته شده است؛ در این حالت
    // پیامک تأیید برای هنرجو می‌رود. «در انتظار» یعنی فاکتور است و اگر مدیر بخواهد
    // لینک پرداخت هم پیامک می‌شود.
    const paidNow = b.paid === true;
    const notifyLink = b.notifyLink === true && !paidNow;

    // یک فاکتور برای هر هنرجوی انتخاب‌شده، به‌صورت یک‌جا.
    const created = await prisma.$transaction(targets.map((t) => prisma.payment.create({
      data: {
        userId: t.id,
        title,
        amount,
        courseKey: course ? course.key : null,
        courseTitle: course ? course.title : null,
        createdById: user.id,
        status: paidNow ? 'paid' : 'pending',
        method: paidNow ? 'manual' : null,
        paidAt: paidNow ? new Date() : null,
      },
    })));
    // ارتقای هنرجویانِ انتخاب‌شده به همین دوره (فقط وقتی به دوره وصل و ارتقا خواسته شده باشد).
    if (course && b.promote) {
      await prisma.user.updateMany({ where: { id: { in: targets.map((t) => t.id) } }, data: { courseTitle: course.title } });
    }

    // اطلاع‌رسانی بعد از ثبت؛ خطای پیامک هرگز ثبت پرداخت را برنمی‌گرداند.
    const byId = new Map(targets.map((t) => [t.id, t]));
    let smsSent = 0;
    for (const payment of created) {
      const student = byId.get(payment.userId);
      if (paidNow) {
        await notifyPayment(payment, student);
        const r = await sendPurchaseSms({
          kind: 'course',
          phone: student?.phone,
          name: student?.displayName,
          title: payment.courseTitle || payment.title,
          amount: payment.amount,
        });
        if (r?.delivered) smsSent += 1;
      } else if (notifyLink) {
        const link = `${(await siteUrl())}/dashboard/pay/${payment.id}`;
        const r = await sendPaymentLinkSms({
          phone: student?.phone,
          name: student?.displayName,
          title: payment.title,
          amount: payment.amount,
          link,
        });
        if (r?.delivered) smsSent += 1;
      }
    }

    return Response.json({ ok: true, count: targets.length, paid: paidNow, smsSent });
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }
}
