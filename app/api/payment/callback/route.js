import { prisma } from '@/lib/prisma';
import { zibalVerify, siteUrl } from '@/lib/zibal';
import { grantCourseAccess } from '@/lib/onlineCourses';
import { notifyPayment } from '@/lib/paymentNotify';
import { sendPurchaseSms } from '@/lib/purchaseSms';
import { sendMessage, isBaleConfigured } from '@/lib/bale';
import { sendFormSms } from '@/lib/formSms';
import { responseMobile, responseName } from '@/lib/forms';
import { installmentLabel } from '@/lib/installments';

export const dynamic = 'force-dynamic';

// بازگشت از درگاه زیبال. زیبال با پارامترهای query برمی‌گردد: trackId, success, status, orderId.
// امنیت: پارامترهای callback امضا ندارند و قابل جعل‌اند؛ پس «تنها منبعِ حقیقت» فراخوانیِ verify است.
export async function GET(request) {
  const site = siteUrl();
  // from=form یعنی بازگشت به همان فرمِ ثبت‌نام، نه داشبورد؛ کاربر فرم‌دهنده
  // حساب کاربری ندارد و دکمهٔ «داشبورد» برایش بی‌معناست.
  // inst= توکن اقساط؛ بدون آن کاربر بعد از پرداخت قسط اول هیچ راهی به لینک
  // پرداخت قسط‌های بعدی نداشت.
  const back = (status, ref, fromForm, inst) =>
    Response.redirect(
      `${site}/payment/result?status=${status}${ref ? `&ref=${encodeURIComponent(ref)}` : ''}${fromForm ? '&from=form' : ''}${inst ? `&inst=${encodeURIComponent(inst)}` : ''}`,
      302,
    );

  const { searchParams } = new URL(request.url);
  const trackId = searchParams.get('trackId');
  const success = searchParams.get('success');
  if (!trackId) return back('failed');

  // رکوردِ مرتبط را بر اساس trackId پیدا کن (اول فاکتورهای پرداخت، سپس سفارش کتاب).
  const payment = await prisma.payment.findFirst({ where: { gatewayTrackId: trackId } });
  const order = payment
    ? null
    : await prisma.bookOrder.findFirst({
        where: { gatewayTrackId: trackId },
        include: { book: { select: { title: true } } },
      });
  // ثبت‌نامِ فرم پرداخت‌دار (بدون حساب کاربری). قسط‌های بعدی که از صفحهٔ اقساط
  // پرداخت می‌شوند trackId را روی خودِ قسط نگه می‌دارند، نه روی پاسخ؛ پس هر دو
  // حالت بررسی می‌شود وگرنه پول از درگاه کم می‌شد ولی قسط «پرداخت‌شده» نمی‌شد.
  const formResponse = payment || order
    ? null
    : await prisma.formResponse.findFirst({
        where: {
          OR: [
            { gatewayTrackId: trackId },
            { installments: { some: { gatewayTrackId: trackId } } },
          ],
        },
        include: {
          form: { select: { title: true, slug: true, fields: true, smsToRespondent: true, smsWorkshop: true } },
          installments: { orderBy: { number: 'asc' } },
        },
      });
  if (!payment && !order && !formResponse) return back('failed');

  // اگر کاربر پرداخت را لغو کرد یا ناموفق بود.
  if (success !== '1') {
    // لغو پرداختِ یک قسط، کل ثبت‌نام را لغو نمی‌کند؛ فقط همان قسط علامت می‌خورد.
    const ownInstallment = formResponse?.installments.find((i) => i.gatewayTrackId === trackId);
    if (ownInstallment) {
      if (ownInstallment.status !== 'paid') {
        await prisma.formInstallment.update({ where: { id: ownInstallment.id }, data: { status: 'canceled' } });
      }
    } else if (formResponse && formResponse.paymentStatus !== 'paid') {
      await prisma.formResponse.update({ where: { id: formResponse.id }, data: { paymentStatus: 'canceled' } });
    }
    return back('canceled', null, Boolean(formResponse), formResponse?.payToken);
  }

  // تأیید نهایی از سمت درگاه.
  const v = await zibalVerify({ trackId });
  if (!v.ok) {
    const ownInstallment = formResponse?.installments.find((i) => i.gatewayTrackId === trackId);
    if (ownInstallment) {
      if (ownInstallment.status !== 'paid') {
        await prisma.formInstallment.update({ where: { id: ownInstallment.id }, data: { status: 'failed' } });
      }
    } else if (formResponse && formResponse.paymentStatus !== 'paid') {
      await prisma.formResponse.update({ where: { id: formResponse.id }, data: { paymentStatus: 'failed' } });
    }
    return back('failed', null, Boolean(formResponse), formResponse?.payToken);
  }

  if (payment) {
    // idempotent: اگر قبلاً پرداخت‌شده ثبت شده، دوباره اعطا/اطلاع نده.
    if (payment.status !== 'paid') {
      const expectedRial = Math.round(payment.amount * 10);
      if (v.amountRial && v.amountRial !== expectedRial) return back('failed'); // محافظت در برابر دستکاریِ مبلغ
      const updated = await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'paid', method: 'online', paidAt: new Date(), gatewayRefId: v.refNumber },
      });
      // خریدِ دورهٔ آنلاین → اعطای خودکارِ دسترسی.
      if (updated.courseId) {
        await grantCourseAccess(updated.userId, updated.courseId, { source: 'gateway' });
      }
      const student = await prisma.user.findUnique({
        where: { id: updated.userId },
        select: { displayName: true, phone: true },
      });
      await notifyPayment(updated, student);
      // پیامک تأیید خرید برای خودِ خریدار
      await sendPurchaseSms({
        kind: 'course',
        phone: student?.phone,
        name: student?.displayName,
        title: updated.courseTitle || updated.title,
        amount: updated.amount,
        refId: v.refNumber,
      });
    }
    return back('success', v.refNumber);
  }

  // ثبت‌نامِ فرم پرداخت‌دار
  if (formResponse) {
    // اگر این ثبت‌نام اقساطی است، تراکنش به یکی از اقساط پرداخت‌نشده تعلق دارد.
    // مبلغِ همان قسط ملاک تأیید است، نه کل مبلغ ثبت‌نام.
    // اول قسطی که همین trackId روی خودش ثبت شده (پرداخت از صفحهٔ اقساط)؛ اگر نبود
    // (پرداخت قسط اول هنگام ثبت‌نام) با مبلغ تطبیق داده می‌شود. بدون این ترتیب،
    // پرداخت دوبارهٔ یک قسط می‌توانست قسط بعدیِ هم‌مبلغ را اشتباهاً تسویه کند.
    const byTrack = formResponse.installments.find((i) => i.gatewayTrackId === trackId);
    const unpaidByAmount = v.amountRial
      ? formResponse.installments.find(
        (i) => i.status !== 'paid' && Math.round(i.amount * 10) === v.amountRial,
      )
      : formResponse.installments.find((i) => i.status !== 'paid');
    // اگر همهٔ اقساطِ هم‌مبلغ قبلاً پرداخت شده باشند، همین تراکنش قبلاً ثبت شده است؛
    // نتیجهٔ موفق (idempotent) برمی‌گردد تا رفرشِ صفحهٔ نتیجه «ناموفق» نشان ندهد.
    const paidByAmount = v.amountRial
      ? formResponse.installments.find((i) => Math.round(i.amount * 10) === v.amountRial)
      : null;
    const installment = byTrack || unpaidByAmount || paidByAmount;

    if (installment) {
      if (installment.status !== 'paid') {
        const expectedRial = Math.round(installment.amount * 10);
        if (v.amountRial && v.amountRial !== expectedRial) return back('failed', null, true, formResponse.payToken);
        await prisma.formInstallment.update({
          where: { id: installment.id },
          data: { status: 'paid', paidAt: new Date(), gatewayRefId: v.refNumber },
        });

        const paidCount = formResponse.installments.filter((i) => i.status === 'paid').length + 1;
        const allPaid = paidCount >= formResponse.installments.length;
        // ثبت‌نام وقتی «پرداخت‌شده» می‌شود که همهٔ اقساط تسویه شوند؛ تا آن زمان
        // وضعیت «در انتظار پرداخت» می‌ماند تا مانده در پنل مالی گم نشود.
        if (allPaid) {
          await prisma.formResponse.update({
            where: { id: formResponse.id },
            data: { paymentStatus: 'paid', paidAt: new Date(), gatewayRefId: v.refNumber },
          });
        }

        try {
          if (isBaleConfigured()) {
            const fields = Array.isArray(formResponse.form?.fields) ? formResponse.form.fields : [];
            const data = formResponse.data && typeof formResponse.data === 'object' ? formResponse.data : {};
            const person = fields
              .filter((f) => ['text', 'tel', 'email'].includes(f.type))
              .map((f) => data[f.id])
              .find((value) => value);
            const amount = Number(installment.amount || 0).toLocaleString('fa-IR');
            await sendMessage([
              allPaid ? '✅ تسویهٔ کامل ثبت‌نام اقساطی' : '✅ پرداخت یک قسط انجام شد',
              `فرم: ${formResponse.form?.title || 'فرم'}`,
              person ? `نام: ${String(person).slice(0, 80)}` : null,
              installmentLabel(installment.number, formResponse.installments.length),
              `مبلغ: ${amount} تومان`,
              `پیگیری: ${v.refNumber || '—'}`,
            ].filter(Boolean).join('\n'));
          }
        } catch {
          /* اطلاع‌رسانی نباید مسیر پرداخت را مختل کند */
        }

        // پیامک تأیید پرداخت قسط به خودِ پرداخت‌کننده؛ مثل حالت یک‌جا، فقط اگر
        // فرم پیامک داشته باشد. مبلغِ پیامک همان مبلغ همین قسط است.
        try {
          if (formResponse.form?.smsToRespondent) {
            const fields = Array.isArray(formResponse.form?.fields) ? formResponse.form.fields : [];
            const data = formResponse.data && typeof formResponse.data === 'object' ? formResponse.data : {};
            await sendFormSms({
              kind: 'paid',
              phone: responseMobile(fields, data),
              name: responseName(fields, data),
              form: formResponse.form?.title,
              workshop: formResponse.form?.smsWorkshop,
              amount: installment.amount,
              refId: v.refNumber,
            });
          }
        } catch {
          /* پیامک نباید مسیر پرداخت را مختل کند */
        }
      }
      return back('success', v.refNumber, true, formResponse.payToken);
    }

    // idempotent: اگر قبلاً پرداخت‌شده ثبت شده، دوباره اطلاع نده.
    if (formResponse.paymentStatus !== 'paid') {
      const expectedRial = Math.round((formResponse.paymentAmount || 0) * 10);
      if (expectedRial && v.amountRial && v.amountRial !== expectedRial) return back('failed', null, true, formResponse.payToken);
      await prisma.formResponse.update({
        where: { id: formResponse.id },
        data: { paymentStatus: 'paid', paidAt: new Date(), gatewayRefId: v.refNumber },
      });
      try {
        if (isBaleConfigured()) {
          const fields = Array.isArray(formResponse.form?.fields) ? formResponse.form.fields : [];
          const data = formResponse.data && typeof formResponse.data === 'object' ? formResponse.data : {};
          const person = fields
            .filter((f) => ['text', 'tel', 'email'].includes(f.type))
            .map((f) => data[f.id])
            .find((value) => value);
          const money = Number(formResponse.paymentAmount || 0).toLocaleString('fa-IR');
          await sendMessage([
            '✅ پرداخت شهریه انجام شد',
            `فرم: ${formResponse.form?.title || 'فرم'}`,
            person ? `نام: ${String(person).slice(0, 80)}` : null,
            `مبلغ: ${money} تومان`,
            `پیگیری: ${v.refNumber || '—'}`,
          ].filter(Boolean).join('\n'));
        }
      } catch {
        /* اطلاع‌رسانی نباید مسیر پرداخت را مختل کند */
      }

      // پیامک تأیید پرداخت به خودِ پرداخت‌کننده (فقط اگر فرم پیامک داشته باشد).
      try {
        if (formResponse.form?.smsToRespondent) {
          const fields = Array.isArray(formResponse.form?.fields) ? formResponse.form.fields : [];
          const data = formResponse.data && typeof formResponse.data === 'object'
            ? formResponse.data
            : {};
          await sendFormSms({
            kind: 'paid',
            phone: responseMobile(fields, data),
            name: responseName(fields, data),
            form: formResponse.form?.title,
            workshop: formResponse.form?.smsWorkshop,
            amount: formResponse.paymentAmount,
            refId: v.refNumber,
          });
        }
      } catch {
        /* پیامک نباید مسیر پرداخت را مختل کند */
      }
    }
    return back('success', v.refNumber, true, formResponse.payToken);
  }

  // سفارشِ کتاب
  if (order.status !== 'paid') {
    if (order.amount && v.amountRial && v.amountRial !== Math.round(order.amount * 10)) return back('failed');
    await prisma.bookOrder.update({
      where: { id: order.id },
      data: { status: 'paid', method: 'online', paidAt: new Date(), gatewayRefId: v.refNumber },
    });
    try {
      if (isBaleConfigured()) {
        const money = Number(order.amount || 0).toLocaleString('fa-IR');
        await sendMessage(
          ['📚 سفارش کتاب پرداخت شد', `نام: ${order.name}`, `تلفن: ${order.phone}`, `تعداد: ${order.quantity}`, `مبلغ: ${money} تومان`].join('\n'),
        );
      }
    } catch {
      /* اطلاع‌رسانی نباید مسیر پرداخت را مختل کند */
    }
    // پیامک تأیید خرید برای خودِ خریدار
    await sendPurchaseSms({
      kind: 'book',
      phone: order.phone,
      name: order.name,
      title: order.book?.title,
      amount: order.amount,
      quantity: order.quantity,
      refId: v.refNumber,
    });
  }
  return back('success', v.refNumber);
}
