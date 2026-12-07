// یادآوری پیامکیِ ثبت‌نامِ نیمه‌کاره: هر کس فرمِ پرداخت‌دار را ثبت کرد ولی پول را نداد،
// بعد از یک فاصلهٔ زمانیِ قابل‌تنظیم از پنل **یک‌بار** پیامک یادآوری با لینک پرداخت می‌گیرد.
// مثل یادآوری سبد رهاشدهٔ کتاب، خطا را هرگز به بالادست پرتاب نمی‌کند تا اجرای دوره‌ای متوقف نشود.
//
// عمداً از siteContent.js استفاده نمی‌شود؛ آن فایل از alias «@/» بهره می‌برد که فقط داخل
// کامپایلر Next.js حل می‌شود، ولی این ماژول باید از اسکریپت مستقل کران (node خام) هم اجرا شود.
// پیش‌فرض‌ها باید با گروه «formReminderSms» در lib/siteContent.js یکی بمانند.
import { sendTextSms, isTextSmsConfigured } from './sms.js';
import { prisma } from './prisma.js';
import { zibalRequest, isZibalConfigured, siteUrl } from './zibal.js';

const SETTING_DEFAULTS = {
  'formReminderSms.enabled': 'روشن',
  'formReminderSms.delayMinutes': '60',
  'formReminderSms.text':
    '{نام} عزیز، ثبت‌نام شما در «{فرم}» نیمه‌کاره ماند و پرداخت انجام نشد.\nمبلغ باقی‌مانده: {مبلغ} تومان\nبرای تکمیل ثبت‌نام کلیک کنید:\n{لینک}\nخانواده برداشت',
};

async function readSetting(key) {
  const row = await prisma.siteContent.findUnique({ where: { key } }).catch(() => null);
  return row ? row.value : SETTING_DEFAULTS[key];
}

const money = (n) => Number(n || 0).toLocaleString('fa-IR');

// ارقام فارسی/عربی و پیش‌شمارهٔ ۹۸ را به شکل 09xxxxxxxxx درمی‌آورد.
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

const PHONE_LABEL = /(موبایل|همراه|تلفن|تماس|شماره|phone|mobile|tel)/i;

function fieldLabel(field) {
  return String(field?.label || '').trim();
}

// همان قاعدهٔ responseMobile/responseName در lib/forms.js، به‌صورت محلی تا وابسته به alias نباشیم.
function respondentName(fields, data) {
  for (const f of fields || []) {
    if (!['text', 'textarea'].includes(f.type)) continue;
    const v = String(data?.[f.id] ?? '').trim();
    if (v) return v;
  }
  return '';
}

function respondentMobile(fields, data) {
  const list = fields || [];
  for (const f of list) {
    if (f.type !== 'tel') continue;
    const m = normalizeMobile(data?.[f.id]);
    if (m) return m;
  }
  for (const f of list) {
    if (!['text', 'textarea'].includes(f.type)) continue;
    if (!PHONE_LABEL.test(fieldLabel(f))) continue;
    const m = normalizeMobile(data?.[f.id]);
    if (m) return m;
  }
  return null;
}

const PLACEHOLDERS = {
  '{نام}': 'name',
  '{فرم}': 'form',
  '{مبلغ}': 'amount',
  '{لینک}': 'link',
};

function fillTemplate(template, vars) {
  let out = String(template || '');
  for (const [token, field] of Object.entries(PLACEHOLDERS)) {
    out = out.split(token).join(vars[field] ?? '');
  }
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line && !/^[^:：]{1,30}[:：]$/.test(line))
    .join('\n');
}

const DEFAULT_DELAY_MINUTES = 60;
const CLAIM_TIMEOUT_MINUTES = 10; // قفلِ یتیمِ اجرای قطع‌شده بعد از این مدت آزاد می‌شود
const MAX_PER_RUN = 50;

/**
 * یک دور از بررسی و ارسال یادآوری برای ثبت‌نام‌های نیمه‌کاره (پرداخت‌نشده).
 * @returns {Promise<{checked:number, sent:number, failed:number, skipped:number, disabled:boolean}>}
 */
export async function sendFormPaymentReminders() {
  const summary = { checked: 0, sent: 0, failed: 0, skipped: 0, disabled: false };

  if (!isTextSmsConfigured()) {
    summary.disabled = true;
    return summary;
  }

  const [enabled, delayMinutesRaw, template] = await Promise.all([
    readSetting('formReminderSms.enabled'),
    readSetting('formReminderSms.delayMinutes'),
    readSetting('formReminderSms.text'),
  ]);
  if (String(enabled || '').trim() === 'خاموش') {
    summary.disabled = true;
    return summary;
  }

  const delayMinutes = Number(delayMinutesRaw);
  const effectiveDelay = Number.isFinite(delayMinutes) && delayMinutes > 0 ? delayMinutes : DEFAULT_DELAY_MINUTES;

  const threshold = new Date(Date.now() - effectiveDelay * 60_000);
  const claimStale = new Date(Date.now() - CLAIM_TIMEOUT_MINUTES * 60_000);

  const candidates = await prisma.formResponse.findMany({
    where: {
      paymentStatus: 'pending',
      paymentAmount: { not: null },
      reminderSmsSentAt: null,
      createdAt: { lte: threshold },
      OR: [{ reminderSmsClaimedAt: null }, { reminderSmsClaimedAt: { lt: claimStale } }],
    },
    include: {
      form: { select: { title: true, fields: true } },
      installments: { orderBy: { number: 'asc' } },
    },
    orderBy: { createdAt: 'asc' },
    take: MAX_PER_RUN,
  });

  summary.checked = candidates.length;
  const site = String((await siteUrl()) || '').replace(/\/+$/, '');

  for (const response of candidates) {
    // قفل شرطی: اگر بین کوئری و این لحظه پرداخت کامل شد یا اجرای دیگری قفل کرد، رد می‌شود.
    const claim = await prisma.formResponse.updateMany({
      where: {
        id: response.id,
        paymentStatus: 'pending',
        reminderSmsSentAt: null,
        OR: [{ reminderSmsClaimedAt: null }, { reminderSmsClaimedAt: { lt: claimStale } }],
      },
      data: { reminderSmsClaimedAt: new Date() },
    });
    if (claim.count === 0) {
      summary.skipped++;
      continue;
    }

    const releaseClaim = () =>
      prisma.formResponse
        .updateMany({
          where: { id: response.id, paymentStatus: 'pending', reminderSmsSentAt: null },
          data: { reminderSmsClaimedAt: null },
        })
        .catch(() => {});

    try {
      const fields = response.form?.fields || [];
      const mobile = respondentMobile(fields, response.data);
      if (!mobile) {
        // شمارهٔ معتبر ندارد؛ علامت‌گذاری می‌کنیم تا هر دور دوباره بررسی نشود.
        await prisma.formResponse.update({
          where: { id: response.id },
          data: { reminderSmsSentAt: new Date() },
        });
        console.log('form reminder sms skipped: no valid mobile', response.id);
        summary.skipped++;
        continue;
      }

      const remainingInstallments = (response.installments || []).filter((i) => i.status !== 'paid');
      const remaining = remainingInstallments.length
        ? remainingInstallments.reduce((sum, i) => sum + Number(i.amount || 0), 0)
        : Number(response.paymentAmount || 0);
      if (!remaining) {
        await releaseClaim();
        summary.skipped++;
        continue;
      }

      let link = '';
      if (response.payToken) {
        // پاسخ اقساطی: صفحهٔ امن اقساط همیشه اولین قسطِ پرداخت‌نشده را به درگاه می‌فرستد،
        // پس لینک تازه لازم نیست و کاربر از هر دستگاهی می‌تواند ادامه دهد.
        link = `${site}/installments/${response.payToken}`;
      } else {
        // پرداخت یک‌جا: تراکنش تازه می‌سازیم تا لینک داخل پیامک منقضی نباشد و callback
        // با همین trackId روی خود پاسخ پیدا شود (همان الگوی یادآوری سبد کتاب).
        if (!isZibalConfigured()) {
          console.error('form reminder sms: zibal not configured, skip', response.id);
          await releaseClaim();
          summary.failed++;
          continue;
        }
        const gw = await zibalRequest({
          amountToman: remaining,
          orderId: response.id,
          description: `تکمیل ثبت‌نام ${response.form?.title || ''}`.slice(0, 250),
          mobile,
        });
        if (!gw.ok) {
          console.error('form reminder sms: zibal request failed', response.id, gw.error);
          await releaseClaim();
          summary.failed++;
          continue;
        }
        await prisma.formResponse.update({
          where: { id: response.id },
          data: { gatewayTrackId: gw.trackId },
        });
        link = gw.startUrl;
      }

      const text = fillTemplate(template, {
        name: respondentName(fields, response.data),
        form: String(response.form?.title || '').trim(),
        amount: money(remaining),
        link,
      });
      if (!text) {
        await releaseClaim();
        summary.skipped++;
        continue;
      }

      const result = await sendTextSms(mobile, text);
      // ثبت در تاریخچهٔ «پیامک‌ها»ی پنل (فهرست واحد ارسال‌ها).
      await prisma.smsMessage
        .create({
          data: {
            phone: mobile,
            body: text,
            kind: 'form_reminder',
            status: result.delivered ? 'sent' : 'failed',
            providerId: result.delivered ? String(result.messageId || result.packId || '') || null : null,
            error: result.delivered ? null : String(result.detail || result.reason || '').slice(0, 300) || null,
            userId: null,
            actorName: 'سیستم',
          },
        })
        .catch(() => {});
      if (result.delivered) {
        await prisma.formResponse.update({
          where: { id: response.id },
          data: { reminderSmsSentAt: new Date() },
        });
        console.log('form reminder sms sent:', mobile.slice(-4).padStart(7, '*'), `id=${result.messageId || '-'}`, response.id);
        summary.sent++;
      } else {
        console.error('form reminder sms failed:', response.id, result.reason, result.detail || '');
        await releaseClaim();
        summary.failed++;
      }
    } catch (err) {
      console.error('sendFormPaymentReminders item failed:', response.id, err?.message || err);
      await releaseClaim();
      summary.failed++;
    }
  }

  return summary;
}
