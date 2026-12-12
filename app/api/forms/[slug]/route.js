import { prisma } from '@/lib/prisma';
import { isBaleConfigured, sendMessage } from '@/lib/bale';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { validateSubmission, responseMobile, responseName } from '@/lib/forms';
import { sendFormSms } from '@/lib/formSms';
import { zibalRequest, isZibalConfigured } from '@/lib/zibal';
import { siteUrl } from '@/lib/siteUrl';
import { splitAmount, dueDates, normalizeInstallments, normalizeIntervalDays, newPayToken } from '@/lib/installments';

// مبلغ تومان را با جداکنندهٔ هزارگان فارسی برای نمایش در پیام‌ها.
function money(value) {
  return Number(value || 0).toLocaleString('fa-IR');
}

// دریافت پاسخ فرم عمومی. فقط فرم منتشرشده پاسخ می‌گیرد؛
// محدودیت نرخ جلوی پر شدن دیتابیس با ارسال انبوه را می‌گیرد.
//
// فرمِ پرداخت‌دار: پاسخ ابتدا ذخیره می‌شود، بعد تراکنش درگاه ساخته می‌شود و
// کاربر به درگاه می‌رود. اگر ساخت تراکنش شکست بخورد، پاسخ ذخیره‌شده می‌ماند و
// وضعیتش «در انتظار پرداخت» است تا مدیر پیگیری کند؛ پاسخ کاربر از بین نمی‌رود.
export async function POST(request, { params }) {
  try {
    const { slug } = await params;

    const ip = String(request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '')
      .split(',')[0].trim().slice(0, 64) || 'unknown';
    const rateKey = `form:${slug}:${ip}`;
    if (await isLocked(rateKey, { max: 5 })) {
      return Response.json({ ok: false, error: 'تعداد ارسال‌ها زیاد بود. چند دقیقه بعد دوباره تلاش کنید.' }, { status: 429 });
    }

    const form = await prisma.form.findUnique({
      where: { slug },
      select: {
        id: true, title: true, status: true, fields: true, successText: true, notifyBale: true, smsToRespondent: true, smsWorkshop: true,
        paymentEnabled: true, paymentAmount: true, paymentTitle: true, paymentOptional: true,
        paymentInstallments: true, paymentIntervalDays: true,
      },
    });
    if (!form || form.status !== 'published') {
      return Response.json({ ok: false, error: 'این فرم در دسترس نیست.' }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return Response.json({ ok: false, error: 'پاسخ‌ها معتبر نیستند.' }, { status: 400 });
    }

    const fields = Array.isArray(form.fields) ? form.fields : [];
    const { data, errors } = validateSubmission(fields, body);
    if (Object.keys(errors).length) {
      return Response.json({ ok: false, error: 'چند بخش را درست تکمیل کنید.', fields: errors }, { status: 400 });
    }

    await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

    // پرداخت فقط وقتی معنا دارد که مبلغ تنظیم شده باشد. اگر پرداخت «اختیاری» نباشد
    // و درگاه آماده نباشد، پاسخ ثبت نمی‌شود تا ثبت‌نام ناقص به مدیر نرسد.
    const wantsPayment = Boolean(form.paymentEnabled && form.paymentAmount);
    const gatewayReady = isZibalConfigured();
    if (wantsPayment && !form.paymentOptional && !gatewayReady) {
      return Response.json(
        { ok: false, error: 'پرداخت آنلاین در این لحظه در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید یا با ما تماس بگیرید.' },
        { status: 503 },
      );
    }

    const response = await prisma.formResponse.create({
      data: {
        formId: form.id,
        data,
        ip: ip === 'unknown' ? null : ip,
        userAgent: String(request.headers.get('user-agent') || '').slice(0, 300) || null,
        paymentStatus: wantsPayment ? 'pending' : 'none',
        paymentAmount: wantsPayment ? form.paymentAmount : null,
      },
    });

    // اگر فرم اقساطی است، سهم هر قسط همین حالا محاسبه و ثبت می‌شود تا هم لینک
    // پرداخت اقساط بعدی وجود داشته باشد و هم پنل بدهیِ هر نفر را بداند.
    // اگر خود پاسخ‌دهنده صریحاً اقساط را نخواسته باشد (installments:false)،
    // کل مبلغ یک‌جا می‌رود و ردیف اقساطی ساخته نمی‌شود.
    const wantsInstallments = body?.installments !== false;
    const installmentCount = wantsPayment && wantsInstallments ? normalizeInstallments(form.paymentInstallments) : 1;
    let firstAmount = wantsPayment ? form.paymentAmount : null;
    let payToken = null;
    if (wantsPayment && installmentCount > 1) {
      const parts = splitAmount(form.paymentAmount, installmentCount);
      const dates = dueDates(installmentCount, normalizeIntervalDays(form.paymentIntervalDays));
      payToken = newPayToken();
      await prisma.formInstallment.createMany({
        data: parts.map((amount, i) => ({
          responseId: response.id,
          number: i + 1,
          amount,
          dueDate: dates[i],
        })),
      });
      await prisma.formResponse.update({ where: { id: response.id }, data: { payToken } });
      firstAmount = parts[0];
    }

    const site = await siteUrl();
    const lines = fields
      .map((f) => {
        const value = data[f.id];
        if (value === undefined || value === '') return null;
        const text = Array.isArray(value) ? value.join('، ') : String(value);
        // عکس با نشانی کامل می‌رود تا در بله هم باز شود.
        const shown = f.type === 'image' ? `${site}${text}` : text;
        return `${f.label}: ${shown.slice(0, 300)}`;
      })
      .filter(Boolean);

    if (form.notifyBale && isBaleConfigured()) {
      const ping = [
        `📋 پاسخ تازه — ${form.title}`,
        ...lines.slice(0, 20),
        wantsPayment
          ? `💰 مبلغ: ${money(form.paymentAmount)} تومان (در انتظار پرداخت)`
            + (installmentCount > 1 ? `\n🗓 ${money(installmentCount)} قسط · قسط اول: ${money(firstAmount)} تومان` : '')
          : null,
        `پنل: https://www.bardashtt.com/dashboard/admin/forms/${form.id}`,
      ].filter(Boolean).join('\n');
      sendMessage(ping).catch(() => {});
    }

    // پیامک تأیید به خودِ پاسخ‌دهنده. عمداً بعد از ذخیره و بدون await مسدودکننده
    // اجرا می‌شود که خطای سرویس پیامک هرگز ثبت فرم را مختل نکند.
    // اگر فرم شماره‌ای نداشته باشد، در لاگ می‌ماند تا معلوم باشد چرا پیامکی نرفت.
    const mobile = responseMobile(fields, data);
    if (form.smsToRespondent && mobile) {
      sendFormSms({
        kind: 'submitted',
        phone: mobile,
        name: responseName(fields, data),
        form: form.title,
        workshop: form.smsWorkshop,
      }).catch(() => {});
    } else if (form.smsToRespondent && !mobile) {
      console.log('form sms skipped: no valid mobile', form.slug);
    }

    const installmentsUrl = payToken ? `${site}/installments/${payToken}` : '';

    if (!wantsPayment) {
      return Response.json({ ok: true, message: form.successText });
    }

    // پرداخت اختیاری و درگاه خاموش: پاسخ ثبت شده، فقط پرداخت انجام نشده است.
    if (!gatewayReady) {
      return Response.json({ ok: true, message: form.successText, paid: false, installmentsUrl });
    }

    const r = await zibalRequest({
      amountToman: firstAmount,
      orderId: response.id,
      description: `${form.paymentTitle || form.title}`.slice(0, 200),
      mobile: responseMobile(fields, data),
    });

    if (r.ok) {
      await prisma.formResponse.update({
        where: { id: response.id },
        data: { gatewayTrackId: r.trackId },
      });
      return Response.json({
        ok: true,
        redirectUrl: r.startUrl,
        amount: firstAmount,
        installmentsUrl,
        installments: installmentCount > 1 ? { count: installmentCount, first: firstAmount } : undefined,
      });
    }

    // تراکنش ساخته نشد: پاسخ ثبت است و مدیر پیگیری می‌کند.
    return Response.json({
      ok: true,
      paid: false,
      message: 'پاسخ شما ثبت شد، اما اتصال به درگاه پرداخت در این لحظه ممکن نشد. همکاران ما برای هماهنگیِ پرداخت با شما تماس می‌گیرند.',
      installmentsUrl,
    });
  } catch {
    return Response.json({ ok: false, error: 'ثبت پاسخ انجام نشد؛ دوباره تلاش کنید.' }, { status: 500 });
  }
}
