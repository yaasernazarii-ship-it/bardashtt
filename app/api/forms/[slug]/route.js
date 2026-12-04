import { prisma } from '@/lib/prisma';
import { isBaleConfigured, sendMessage } from '@/lib/bale';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { validateSubmission } from '@/lib/forms';

// دریافت پاسخ فرم عمومی. فقط فرم منتشرشده پاسخ می‌گیرد؛
// محدودیت نرخ جلوی پر شدن دیتابیس با ارسال انبوه را می‌گیرد.
export async function POST(request, { params }) {
  try {
    const { slug } = await params;

    const ip = String(request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '')
      .split(',')[0].trim().slice(0, 64) || 'unknown';
    const rateKey = `form:${slug}:${ip}`;
    if (await isLocked(rateKey, { max: 5 })) {
      return Response.json({ ok: false, error: 'تعداد ارسال‌ها زیاد بود. چند دقیقه بعد دوباره تلاش کنید.' }, { status: 429 });
    }

    const form = await prisma.form.findUnique({ where: { slug }, select: { id: true, title: true, status: true, fields: true, successText: true, notifyBale: true } });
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

    await prisma.formResponse.create({
      data: {
        formId: form.id,
        data,
        ip: ip === 'unknown' ? null : ip,
        userAgent: String(request.headers.get('user-agent') || '').slice(0, 300) || null,
      },
    });

    if (form.notifyBale && isBaleConfigured()) {
      const lines = fields
        .map((f) => {
          const value = data[f.id];
          if (value === undefined || value === '') return null;
          const text = Array.isArray(value) ? value.join('، ') : String(value);
          return `${f.label}: ${text.slice(0, 300)}`;
        })
        .filter(Boolean);
      const ping = [
        `📋 پاسخ تازه — ${form.title}`,
        ...lines.slice(0, 20),
        `پنل: https://www.bardashtt.com/dashboard/admin/forms/${form.id}`,
      ].join('\n');
      sendMessage(ping).catch(() => {});
    }

    return Response.json({ ok: true, message: form.successText });
  } catch {
    return Response.json({ ok: false, error: 'ثبت پاسخ انجام نشد؛ دوباره تلاش کنید.' }, { status: 500 });
  }
}
