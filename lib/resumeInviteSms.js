// پیامک دعوت به ساخت رزومه برای حساب‌های هنرجوییِ سایت.
// هدف: هر هنرجوی فعالی که هنوز رزومه‌اش را نساخته، یک‌بار پیامک دعوت بگیرد.
// - فقط نقش «هنرجو» و حساب فعال و حذف‌نشده؛ مدیر/همکار/فیلم‌ساز پیامک نمی‌گیرند.
// - کسی که رزومه دارد یا قبلاً پیامک گرفته (`resumeInviteSmsSentAt`) دوباره نمی‌گیرد.
// - شمارهٔ نامعتبر (مثل نام کاربریِ اشتباهی در فیلد موبایل) رد می‌شود و علامت می‌خورد.
// خطا هرگز به بالادست پرتاب نمی‌شود تا ارسال دسته‌ای وسط کار متوقف نشود.
import { sendTextSms, isTextSmsConfigured } from './sms.js';
import { prisma } from './prisma.js';
import { siteUrl } from './zibal.js';

const SETTING_DEFAULTS = {
  'resumeInviteSms.enabled': 'روشن',
  'resumeInviteSms.text':
    '{نام} عزیز، رزومهٔ بازیگری‌ات در سایت برداشت هنوز ساخته نشده است.\nبا چند دقیقه وقت، معرفی و عکس‌هایت را تکمیل کن تا در بانک بازیگران دیده شوی:\n{لینک}\nخانواده برداشت',
};

async function readSetting(key) {
  const row = await prisma.siteContent.findUnique({ where: { key } }).catch(() => null);
  return row ? row.value : SETTING_DEFAULTS[key];
}

// ارقام فارسی/عربی و پیش‌شمارهٔ ۹۸ را به شکل 09xxxxxxxxx درمی‌آورد؛ نامعتبر ⇒ null.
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

const firstName = (user) => {
  const name = String(user.displayName || '').trim();
  return name ? name.split(/\s+/)[0] : '';
};

function fillTemplate(template, vars) {
  let out = String(template || '');
  for (const [token, value] of Object.entries(vars)) out = out.split(token).join(value ?? '');
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line && !/^[^:：]{1,30}[:：]$/.test(line))
    .join('\n');
}

const BASE_WHERE = {
  role: 'student',
  active: true,
  deletedAt: null,
  actorResume: null,
};

/**
 * فهرست گیرندگانِ دعوت: هنرجوی فعالِ بدون رزومه، با شمارهٔ معتبر، که هنوز دعوت نشده.
 * شمارهٔ کامل به پنل برنمی‌گردد؛ فقط چند رقم آخر.
 */
export async function resumeInviteRecipients() {
  const users = await prisma.user.findMany({
    where: { ...BASE_WHERE, resumeInviteSmsSentAt: null },
    select: { id: true, displayName: true, phone: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  const ready = [];
  const invalid = [];
  for (const user of users) {
    const mobile = normalizeMobile(user.phone);
    if (mobile) ready.push({ ...user, mobile });
    else invalid.push(user);
  }

  const [students, withResume, invited] = await Promise.all([
    prisma.user.count({ where: { role: 'student', active: true, deletedAt: null } }),
    prisma.user.count({ where: { role: 'student', active: true, deletedAt: null, actorResume: { isNot: null } } }),
    prisma.user.count({ where: { role: 'student', active: true, deletedAt: null, resumeInviteSmsSentAt: { not: null } } }),
  ]);

  const text = await readSetting('resumeInviteSms.text');
  const enabled = String((await readSetting('resumeInviteSms.enabled')) || '').trim() !== 'خاموش';
  const site = String((await siteUrl()) || '').replace(/\/+$/, '');
  const link = `${site}/dashboard/resume`;

  return {
    enabled,
    students,
    withResume,
    invited,
    pending: ready.length,
    invalidPhone: invalid.length,
    sample: ready.slice(0, 8).map((u) => ({
      name: u.displayName || 'هنرجو',
      phone: u.mobile.replace(/^(\d{4})\d+(\d{3})$/, '$1***$2'),
    })),
    link,
    preview: fillTemplate(text, { '{نام}': firstName(ready[0] || {}) || 'هنرجو', '{لینک}': link }),
    text,
  };
}

/**
 * ارسال دسته‌ایِ دعوت به ساخت رزومه.
 * @param {{ limit?: number, dryRun?: boolean, userIds?: string[] }} options
 * @returns {Promise<{sent:number, failed:number, skipped:number, remaining:number, disabled:boolean}>}
 */
export async function sendResumeInviteSms({ limit = 50, dryRun = false, userIds = null } = {}) {
  const summary = { sent: 0, failed: 0, skipped: 0, remaining: 0, disabled: false };

  if (!isTextSmsConfigured()) {
    summary.disabled = true;
    return summary;
  }
  const enabled = String((await readSetting('resumeInviteSms.enabled')) || '').trim() !== 'خاموش';
  if (!enabled) {
    summary.disabled = true;
    return summary;
  }

  const textTemplate = await readSetting('resumeInviteSms.text');
  const site = String((await siteUrl()) || '').replace(/\/+$/, '');
  const link = `${site}/dashboard/resume`;

  const where = { ...BASE_WHERE, resumeInviteSmsSentAt: null };
  if (Array.isArray(userIds) && userIds.length) where.id = { in: userIds };

  const users = await prisma.user.findMany({
    where,
    select: { id: true, displayName: true, phone: true },
    orderBy: { createdAt: 'asc' },
    take: Math.max(1, Math.min(Number(limit) || 50, 200)),
  });

  for (const user of users) {
    const mobile = normalizeMobile(user.phone);
    if (dryRun) {
      summary.skipped++;
      continue;
    }
    if (!mobile) {
      // شمارهٔ نامعتبر: علامت می‌زنیم تا هر اجرا دوباره سراغش نرود.
      await prisma.user
        .updateMany({ where: { id: user.id, resumeInviteSmsSentAt: null }, data: { resumeInviteSmsSentAt: new Date() } })
        .catch(() => {});
      summary.skipped++;
      continue;
    }

    // قفل شرطی: اگر در همین فاصله رزومه ساخت یا اجرای دیگری پیامک داد، رد می‌شود.
    const claim = await prisma.user.updateMany({
      where: { id: user.id, ...BASE_WHERE, resumeInviteSmsSentAt: null },
      data: { resumeInviteSmsSentAt: new Date() },
    });
    if (claim.count === 0) {
      summary.skipped++;
      continue;
    }

    try {
      const text = fillTemplate(textTemplate, { '{نام}': firstName(user), '{لینک}': link });
      if (!text) {
        await prisma.user.updateMany({ where: { id: user.id }, data: { resumeInviteSmsSentAt: null } });
        summary.skipped++;
        continue;
      }
      const result = await sendTextSms(mobile, text);
      // در تاریخچهٔ بخش «پیامک‌ها»ی پنل هم ثبت می‌شود تا مدیر یک فهرست واحد ببیند.
      await prisma.smsMessage
        .create({
          data: {
            phone: mobile,
            body: text,
            kind: 'resume_invite',
            status: result.delivered ? 'sent' : 'failed',
            providerId: result.delivered ? String(result.messageId || result.packId || '') || null : null,
            error: result.delivered ? null : String(result.detail || result.reason || '').slice(0, 300) || null,
            userId: user.id,
            actorName: 'سیستم',
          },
        })
        .catch(() => {});
      if (result.delivered) {
        console.log('resume invite sms sent:', mobile.slice(-4).padStart(7, '*'), `id=${result.messageId || '-'}`, user.id);
        summary.sent++;
      } else {
        console.error('resume invite sms failed:', user.id, result.reason, result.detail || '');
        // ناموفق: علامت را برمی‌داریم تا اجرای بعدی دوباره تلاش کند.
        await prisma.user.updateMany({ where: { id: user.id }, data: { resumeInviteSmsSentAt: null } }).catch(() => {});
        summary.failed++;
      }
    } catch (err) {
      console.error('sendResumeInviteSms item failed:', user.id, err?.message || err);
      await prisma.user.updateMany({ where: { id: user.id }, data: { resumeInviteSmsSentAt: null } }).catch(() => {});
      summary.failed++;
    }
  }

  const left = await prisma.user.findMany({
    where: { ...BASE_WHERE, resumeInviteSmsSentAt: null },
    select: { phone: true },
  });
  summary.remaining = left.filter((u) => normalizeMobile(u.phone)).length;
  return summary;
}
