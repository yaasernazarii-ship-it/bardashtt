// درخواست‌های فرم «همکاری» صفحهٔ برداشت سینمای پارس.
// این درخواست‌ها در صندوق گفت‌وگوی پشتیبانی ذخیره می‌شوند (نام گفت‌وگو با پیشوند
// «درخواست همکاری»)، چون آن مسیر از قبل اعلان و پاسخ‌دهی دارد. این فایل همان
// رکوردها را به شکل ساخت‌یافته برمی‌گرداند تا صفحهٔ اختصاصی پنل بتواند نام،
// موبایل، ایمیل، موضوع و متن را جدا نشان بدهد، نه یک تودهٔ متن.
import { prisma } from './prisma.js';
import { sendTextSms, isTextSmsConfigured } from './sms.js';

export const COLLAB_PREFIX = 'درخواست همکاری';

// شماره را با هر قالب (فارسی، عربی، +۹۸) به شکل ۰۹xxxxxxxxx درمی‌آورد.
// عمداً همین‌جا تکرار شده تا این فایل به ماژول سنگین‌تر پیامک پنل وابسته نشود.
function normalizeMobile(input) {
  const latin = String(input || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const digits = latin.replace(/[^\d]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return '0' + digits;
  if (/^989\d{9}$/.test(digits)) return '0' + digits.slice(2);
  return null;
}

/** نام واقعی متقاضی بدون پیشوند برچسب. */
export function collabName(visitorName) {
  const name = String(visitorName || '');
  if (!name.startsWith(COLLAB_PREFIX)) return name;
  return name.slice(COLLAB_PREFIX.length).replace(/^[·\s-]+/, '').trim() || 'بدون نام';
}

/**
 * متن ذخیره‌شدهٔ فرم ساختاری ثابت دارد:
 *   درخواست همکاری — برداشت سینمای پارس
 *   موضوع: …
 *   ایمیل: …        (اختیاری)
 *   <خط خالی>
 *   متن درخواست
 * اینجا همان ساختار به فیلدهای جدا تبدیل می‌شود.
 */
export function parseCooperationBody(body) {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  const read = (prefix) => {
    const line = lines.find((l) => l.startsWith(prefix));
    return line ? line.slice(prefix.length).trim() : '';
  };
  const blank = lines.findIndex((l, i) => i > 0 && !l.trim());
  const message = (blank === -1 ? lines.slice(1) : lines.slice(blank + 1)).join('\n').trim();
  return { subject: read('موضوع:'), email: read('ایمیل:'), message };
}

function serialize(row) {
  const first = row.messages?.[0];
  const parsed = parseCooperationBody(first?.body || '');
  return {
    id: row.id,
    name: collabName(row.visitorName),
    phone: row.visitorPhone || '',
    email: parsed.email,
    subject: parsed.subject,
    message: parsed.message,
    status: row.status,
    unread: row.adminUnread > 0,
    createdAt: row.createdAt.toISOString(),
  };
}

/** فهرست درخواست‌ها + شمارش‌ها برای کارت‌های بالای صفحه. */
export async function listCooperationRequests({ status = 'all', take = 200 } = {}) {
  const base = { visitorName: { startsWith: COLLAB_PREFIX } };
  const where = status === 'open' || status === 'closed'
    ? { ...base, status }
    : status === 'unread'
      ? { ...base, adminUnread: { gt: 0 } }
      : base;

  const [rows, all, unread, open, closed, today] = await Promise.all([
    prisma.supportConversation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(Number(take) || 200, 1), 500),
      include: { messages: { orderBy: { createdAt: 'asc' }, take: 1 } },
    }),
    prisma.supportConversation.count({ where: base }),
    prisma.supportConversation.count({ where: { ...base, adminUnread: { gt: 0 } } }),
    prisma.supportConversation.count({ where: { ...base, status: 'open' } }),
    prisma.supportConversation.count({ where: { ...base, status: 'closed' } }),
    prisma.supportConversation.count({
      where: { ...base, createdAt: { gte: startOfTodayTehran() } },
    }),
  ]);

  return {
    requests: rows.map(serialize),
    stats: { total: all, unread, open, closed, today },
  };
}

/** شروع امروز به وقت تهران (UTC+3:30، بدون ساعت تابستانی) برای شمارش «امروز». */
function startOfTodayTehran() {
  const OFFSET = 3.5 * 3600 * 1000;
  const shifted = new Date(Date.now() + OFFSET);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - OFFSET);
}

/** تغییر وضعیت بررسی یا علامت خوانده‌شدن یک درخواست. */export async function updateCooperationRequest(id, { status, read } = {}) {
  const data = {};
  if (status === 'open' || status === 'closed') data.status = status;
  if (read === true) data.adminUnread = 0;
  if (!Object.keys(data).length) return null;

  const exists = await prisma.supportConversation.findFirst({
    where: { id, visitorName: { startsWith: COLLAB_PREFIX } },
    select: { id: true },
  });
  if (!exists) return null;

  const row = await prisma.supportConversation.update({ where: { id }, data });
  return { id: row.id, status: row.status, unread: row.adminUnread > 0 };
}

/**
 * پاسخ به یک درخواست همکاری: متن در همان رشتهٔ پشتیبانی ثبت می‌شود و — اگر
 * خواسته شود — با پیامک به موبایل متقاضی می‌رود.
 *
 * چرا پیامک؟ متقاضی فرم حساب کاربری ندارد و صفحه‌ای برای دیدن پاسخ ندارد؛
 * بدون پیامک، پاسخ فقط داخل پنل می‌ماند و هرگز به دستش نمی‌رسد.
 */
export async function replyToCooperationRequest(id, { body, sendSms = true, actor = null } = {}) {
  const text = String(body || '').trim().slice(0, 1500);
  if (text.length < 2) return { ok: false, error: 'متن پاسخ را بنویسید.' };

  const row = await prisma.supportConversation.findFirst({
    where: { id, visitorName: { startsWith: COLLAB_PREFIX } },
    include: { messages: { orderBy: { createdAt: 'asc' }, take: 1 } },
  });
  if (!row) return { ok: false, error: 'درخواست یافت نشد.' };

  const name = collabName(row.visitorName);
  const mobile = normalizeMobile(row.visitorPhone || '');

  // پیامک پیش از ثبت ارسال می‌شود تا اگر خطا داشت، کاربر پیام «ثبت شد ولی
  // پیامک نرفت» ببیند، نه اینکه بی‌خبر بماند. خطای پیامک هرگز ثبت پاسخ را
  // برنمی‌گرداند؛ پاسخ در هر حال در پنل می‌ماند.
  let sms = { sent: false, reason: 'not_requested' };
  if (sendSms) {
    if (!isTextSmsConfigured()) {
      sms = { sent: false, reason: 'not_configured' };
    } else if (!mobile) {
      sms = { sent: false, reason: 'invalid_phone' };
    } else {
      const smsText = [
        `${name} عزیز،`,
        'پاسخ درخواست همکاری شما:',
        text,
        '',
        'برداشت سینمای پارس',
        'www.bardashtt.com/cinema-pars',
      ].join('\n');
      const result = await sendTextSms(mobile, smsText);
      sms = result.delivered
        ? { sent: true, messageId: String(result.messageId || result.packId || '') || null }
        : { sent: false, reason: String(result.detail || result.reason || 'failed').slice(0, 200) };
    }

    // هر تلاش پیامک در دفتر ارسال‌های پنل ثبت می‌شود تا تاریخچه یک‌جا باشد.
    await prisma.smsMessage.create({
      data: {
        phone: mobile || String(row.visitorPhone || '').slice(0, 30),
        body: text,
        kind: 'cooperation_reply',
        status: sms.sent ? 'sent' : 'failed',
        providerId: sms.sent ? sms.messageId : null,
        error: sms.sent ? null : String(sms.reason || '').slice(0, 300),
        actorId: actor?.id || null,
        actorName: actor?.displayName || actor?.username || null,
      },
    }).catch(() => {});
  }

  const message = await prisma.supportMessage.create({
    data: { conversationId: id, role: 'admin', body: text },
  });
  await prisma.supportConversation.update({
    where: { id },
    data: { lastMessageAt: new Date(), adminUnread: 0, status: 'closed' },
  });

  return {
    ok: true,
    message: { id: message.id, role: message.role, body: message.body, createdAt: message.createdAt.toISOString() },
    sms,
  };
}
