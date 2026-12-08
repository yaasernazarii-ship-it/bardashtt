// ابزارهای بخش «پیامک‌ها» در پنل مدیریت: وضعیت خط و اعتبار، ارسال دستی/گروهی و تاریخچه.
// کلید SMS فقط سمت سرور خوانده می‌شود و هرگز به مرورگر نمی‌رود؛ اعتبار فقط عدد برگشتی است.
import { prisma } from './prisma.js';
import { sendTextSms, isTextSmsConfigured } from './sms.js';

const CREDIT_URL = 'https://api.sms.ir/v1/credit';

export function normalizeMobile(input) {
  const latin = String(input || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const digits = latin.replace(/[^\d]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return '0' + digits;
  if (/^989\d{9}$/.test(digits)) return '0' + digits.slice(2);
  return null;
}

// هزینهٔ تقریبی هر پیامک روی خط اختصاصی ۳ اعتبار است؛ فقط برای نمایش به مدیر.
export const CREDIT_PER_SMS = 3;

// اعتبار فقط برای نمایش است و هر بار خواندنش یک درخواست به سرویس بیرونی SMS.IR
// می‌زند؛ اگر آن سرویس کند باشد کل صفحهٔ پیامک منتظر می‌ماند. برای همین نتیجه
// ۹۰ ثانیه در حافظه نگه داشته می‌شود و درخواست با مهلت کوتاه انجام می‌شود.
let creditCache = { value: null, at: 0 };
const CREDIT_TTL_MS = 90 * 1000;

export async function smsCredit({ force = false } = {}) {
  if (!process.env.SMS_IR_API_KEY) return null;
  const now = Date.now();
  if (!force && creditCache.value !== null && now - creditCache.at < CREDIT_TTL_MS) {
    return creditCache.value;
  }
  try {
    const res = await fetch(CREDIT_URL, {
      headers: { Accept: 'application/json', 'x-api-key': process.env.SMS_IR_API_KEY },
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    });
    const data = await res.json().catch(() => null);
    if (data?.status === 1 && typeof data.data === 'number') {
      creditCache = { value: data.data, at: now };
      return data.data;
    }
    return creditCache.value;
  } catch {
    // اگر درخواست رد شد، آخرین مقدار معلوم را نشان بده تا صفحه خالی نشود.
    return creditCache.value;
  }
}

/**
 * خلاصهٔ وضعیت بخش پیامک: پیکربندی، خط، اعتبار، صف و شمار هنرجویان با شمارهٔ معتبر.
 */
export async function smsOverview() {
  const [credit, queue, students] = await Promise.all([
    smsCredit(),
    prisma.smsNotificationQueue.groupBy({ by: ['status'], _count: { _all: true } }).catch(() => []),
    prisma.user
      .findMany({ where: { role: 'student', active: true, deletedAt: null }, select: { phone: true } })
      .catch(() => []),
  ]);

  const queueStats = { pending: 0, sending: 0, sent: 0, failed: 0 };
  for (const row of queue) {
    const key = String(row.status || 'pending');
    if (key in queueStats) queueStats[key] = row._count._all;
  }

  const validStudents = students.filter((u) => normalizeMobile(u.phone)).length;

  return {
    configured: isTextSmsConfigured(),
    lineNumber: process.env.SMS_IR_LINE_NUMBER || '',
    credit,
    creditPerSms: CREDIT_PER_SMS,
    estimatedMessages: typeof credit === 'number' ? Math.floor(credit / CREDIT_PER_SMS) : null,
    queue: queueStats,
    students: students.length,
    studentsWithPhone: validStudents,
  };
}

export async function recentSms(limit = 25) {
  const rows = await prisma.smsMessage.findMany({
    orderBy: { createdAt: 'desc' },
    take: Math.max(1, Math.min(Number(limit) || 25, 100)),
  });
  return rows.map((row) => ({
    id: row.id,
    phone: row.phone.replace(/^(\d{4})\d+(\d{3})$/, '$1***$2'),
    body: row.body,
    kind: row.kind,
    status: row.status,
    error: row.error,
    actorName: row.actorName,
    batchId: row.batchId,
    createdAt: row.createdAt,
  }));
}

/**
 * ارسال دستی به یک شماره یا به فهرستی از هنرجویان.
 * @param {{ text: string, phone?: string, userId?: string, audience?: 'students', actor: object }} input
 */
export async function sendManualSms({ text, phone, userId, audience, actor }) {
  if (!isTextSmsConfigured()) {
    return { ok: false, error: 'خط پیامک پیکربندی نشده است.' };
  }
  const body = String(text || '').trim();
  if (!body) return { ok: false, error: 'متن پیامک خالی است.' };
  if (body.length > 1000) return { ok: false, error: 'متن پیامک بیش از ۱۰۰۰ کاراکتر است.' };

  const targets = [];

  if (audience === 'students') {
    const users = await prisma.user.findMany({
      where: { role: 'student', active: true, deletedAt: null },
      select: { id: true, phone: true, displayName: true },
    });
    for (const user of users) {
      const mobile = normalizeMobile(user.phone);
      if (mobile) targets.push({ mobile, userId: user.id });
    }
    if (!targets.length) return { ok: false, error: 'هنرجوی فعالی با شمارهٔ معتبر پیدا نشد.' };
  } else if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, phone: true } });
    if (!user) return { ok: false, error: 'کاربر پیدا نشد.' };
    const mobile = normalizeMobile(user.phone);
    if (!mobile) return { ok: false, error: 'این کاربر شمارهٔ موبایل معتبر ندارد.' };
    targets.push({ mobile, userId: user.id });
  } else {
    const mobile = normalizeMobile(phone);
    if (!mobile) return { ok: false, error: 'شمارهٔ واردشده معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).' };
    targets.push({ mobile, userId: null });
  }

  const batchId = targets.length > 1 ? `batch-${Date.now()}` : null;
  const actorId = actor?.id || null;
  const actorName = actor?.displayName || actor?.username || actor?.phone || null;

  let sent = 0;
  let failed = 0;

  for (const target of targets) {
    const result = await sendTextSms(target.mobile, body);
    const row = {
      phone: target.mobile,
      body,
      kind: targets.length > 1 ? 'group' : 'manual',
      status: result.delivered ? 'sent' : 'failed',
      providerId: result.delivered ? String(result.messageId || result.packId || '') || null : null,
      error: result.delivered ? null : String(result.detail || result.reason || '').slice(0, 300) || null,
      actorId,
      actorName,
      userId: target.userId,
      batchId,
    };
    await prisma.smsMessage.create({ data: row }).catch(() => {});
    if (result.delivered) sent++;
    else failed++;
  }

  // اعتبار پس از ارسال عوض شده؛ کش را کهنه کن تا بار بعد از سرویس خوانده شود.
  if (sent > 0) creditCache.at = 0;

  return { ok: true, sent, failed, total: targets.length, batchId };
}
