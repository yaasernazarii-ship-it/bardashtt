import { prisma } from '@/lib/prisma';
import { sendMessage, isBaleConfigured } from '@/lib/bale';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { loadContent, splitLines } from '@/lib/siteContent';
import { normalizePhone } from '@/lib/forms';
import { sendTextSms } from '@/lib/sms';

// فرم «درخواست همکاری» صفحهٔ برداشت سینمای پارس.
// درخواست در همان صندوق گفت‌وگوی پشتیبانیِ پنل ثبت می‌شود تا مدیر بدون زیرساخت تازه‌ای آن را ببیند،
// و همان اعلان بله هم ارسال می‌شود. هیچ جای دیگری از دیتابیس دست نمی‌خورد.

// گزینه‌های موضوع از پنل خوانده می‌شوند تا اعتبارسنجی با فهرستی که مدیر ویرایش می‌کند یکی بماند.
const FALLBACK_SUBJECTS = [
  'تولید فیلم و سریال',
  'تیزر و ویدیوی تبلیغاتی',
  'موزیک‌ویدیو',
  'مشاورهٔ حقوقی و اخذ مجوز',
  'ارزیابی فیلم‌نامه و استراتژی محتوا',
  'امکان‌سنجی و بودجه‌بندی',
  'روابط عمومی و مدیریت تصویر',
  'سایر',
];

const ADMIN_URL = 'https://www.bardashtt.com/dashboard/admin/support';

function clean(value, max) {
  return String(value ?? '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

export async function POST(request) {
  // اگر جاوااسکریپت صفحه اجرا نشود (کش کهنه، افزونه یا شبکهٔ پیام‌رسان‌ها)، فرم
  // به‌صورت ارسال معمولی مرورگر می‌آید. در این حالت به‌جای پاسخ JSON به همان
  // صفحه برگردانده می‌شویم تا کاربر پیام موفقیت/خطا را ببیند و درخواستش گم نشود.
  const isNativeForm = String(request.headers.get('content-type') || '')
    .includes('application/x-www-form-urlencoded');

  const backToPage = (params) => {
    let base = '';
    try { base = new URL(String(request.headers.get('referer') || '')).pathname; } catch { base = ''; }
    if (!base || base.startsWith('/api/')) base = '/cinema-pars';
    // آدرس بازگشت باید با دامنهٔ عمومی ساخته شود؛ request.url پشت پروکسی به
    // localhost اشاره می‌کند و کاربر را به آدرس داخلی می‌فرستاد.
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
    const proto = request.headers.get('x-forwarded-proto') || 'https';
    const origin = host ? `${proto}://${host}` : new URL(request.url).origin;
    const url = new URL(base, origin);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    url.hash = 'collaborate';
    return Response.redirect(url.toString(), 303);
  };
  const fail = (message, status) => (isNativeForm
    ? backToPage({ formError: message })
    : Response.json({ ok: false, error: message }, { status }));
  const succeed = () => (isNativeForm ? backToPage({ sent: '1' }) : Response.json({ ok: true }));

  try {
    const ip = String(request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '')
      .split(',')[0].trim().slice(0, 64) || 'unknown';
    const rateKey = `cinemaPars:${ip}`;
    if (await isLocked(rateKey, { max: 10 })) {
      return fail('تعداد درخواست‌های ارسالی زیاد بود. کمی بعد دوباره تلاش کنید.', 429);
    }

    let data = {};
    if (isNativeForm) {
      const formData = await request.formData().catch(() => null);
      if (formData) data = Object.fromEntries(formData.entries());
    } else {
      try { data = await request.json(); } catch { /* بدنهٔ نامعتبر */ }
    }

    const name = clean(data.name, 80);
    // شماره با هر زبان یا قالب (فارسی، عربی، +۹۸) پذیرفته و یکدست ذخیره می‌شود.
    const phone = normalizePhone(clean(data.phone, 30));
    const email = clean(data.email, 120);
    const t = await loadContent();
    const subjects = splitLines(t('cp.form.subjects')).length ? splitLines(t('cp.form.subjects')) : FALLBACK_SUBJECTS;
    const requestedSubject = clean(data.subject, 80);
    const subject = subjects.includes(requestedSubject) ? requestedSubject : (subjects[subjects.length - 1] || 'سایر');
    const message = clean(data.message, 2000);

    if (name.length < 3) return fail('نام و نام خانوادگی را کامل وارد کنید.', 400);
    if (!phone) {
      return fail('شمارهٔ تماس معتبر نیست.', 400);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return fail('نشانی ایمیل معتبر نیست.', 400);
    }
    if (message.length < 10) return fail('شرح درخواست را کامل‌تر بنویسید.', 400);

    await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

    const body = [
      'درخواست همکاری — برداشت سینمای پارس',
      `موضوع: ${subject}`,
      email ? `ایمیل: ${email}` : null,
      '',
      message,
    ].filter((line) => line !== null).join('\n');

    // برچسب منبع در نام گفتگو می‌نشیند تا مدیر در فهرست پشتیبانی بدون باز کردن پیام
    // بفهمد این مورد از فرم «درخواست همکاری» صفحهٔ برداشت سینمای پارس آمده است.
    const conversation = await prisma.supportConversation.create({
      data: { visitorName: `درخواست همکاری · ${name}`, visitorPhone: phone || null },
    });
    await prisma.supportMessage.create({
      data: { conversationId: conversation.id, role: 'visitor', body },
    });
    await prisma.supportConversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date(), adminUnread: { increment: 1 }, status: 'open' },
    });

    if (isBaleConfigured()) {
      const ping = [
        '🎬 درخواست همکاری تازه — برداشت سینمای پارس',
        `نام: ${name}`,
        phone ? `موبایل: ${phone}` : null,
        email ? `ایمیل: ${email}` : null,
        `موضوع: ${subject}`,
        `توضیح: ${message.slice(0, 600)}`,
        `پاسخ از پنل: ${ADMIN_URL}`,
      ].filter(Boolean).join('\n');
      sendMessage(ping).catch(() => {});
    }

    // پیامک تأیید به خودِ متقاضی تا بداند درخواستش ثبت شده است.
    // مثل بقیهٔ مسیرها، خطای پیامک هرگز ثبت درخواست را برنمی‌گرداند.
    if (String(t('cp.form.smsEnabled') || '').trim() !== 'خاموش') {
      const smsText = String(t('cp.form.smsText') || '')
        .split('{نام}').join(name)
        .split('{موضوع}').join(subject);
      if (smsText.trim()) sendTextSms(phone, smsText).catch(() => {});
    }

    return succeed();
  } catch {
    return fail('ثبت درخواست انجام نشد. دوباره تلاش کنید.', 500);
  }
}
