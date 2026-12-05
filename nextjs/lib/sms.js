// اتصال به پنل پیامک SMS.IR
//  - ارسال کد تأیید (verify) با قالب مصوب
//  - ارسال پیامک متنی (bulk) با خط اختصاصی، برای اطلاع‌رسانی‌هایی مثل تأیید خرید
// کلید و شناسه‌ها فقط از متغیرهای محیطی خوانده می‌شوند و در کد ذخیره نمی‌شوند.

const VERIFY_URL = 'https://api.sms.ir/v1/send/verify';
const BULK_URL = 'https://api.sms.ir/v1/send/bulk';

export function isSmsConfigured() {
  return !!(process.env.SMS_IR_API_KEY && process.env.SMS_IR_TEMPLATE_ID);
}

// ارسال متنِ آزاد نیازمند خط اختصاصی است (SMS_IR_LINE_NUMBER).
export function isTextSmsConfigured() {
  return !!(process.env.SMS_IR_API_KEY && process.env.SMS_IR_LINE_NUMBER);
}

export async function sendTemplateSms(mobile, templateId, parameters) {
  if (!process.env.SMS_IR_API_KEY || !templateId) return { delivered: false, reason: 'not_configured' };

  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/plain',
        'x-api-key': process.env.SMS_IR_API_KEY,
      },
      body: JSON.stringify({ mobile, templateId: Number(templateId), parameters }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data && data.status === 1) {
      return { delivered: true, messageId: data.data?.messageId };
    }
    return { delivered: false, reason: 'provider_error', detail: data?.message || res.status };
  } catch (err) {
    return { delivered: false, reason: 'network_error', detail: String(err?.message || err) };
  }
}

export async function sendOtpSms(mobile, code) {
  if (!isSmsConfigured()) return { delivered: false, reason: 'not_configured' };
  const paramName = process.env.SMS_IR_PARAM_NAME || 'CODE';
  return sendTemplateSms(mobile, process.env.SMS_IR_TEMPLATE_ID, [{ name: paramName, value: String(code) }]);
}

export async function sendGroupNotificationSms(mobile, link) {
  const templateId = process.env.SMS_IR_GROUP_TEMPLATE_ID || '162830';
  const paramName = process.env.SMS_IR_GROUP_PARAM_NAME || 'CODE';
  return sendTemplateSms(mobile, templateId, [{ name: paramName, value: String(link) }]);
}

// اپراتورهای ایران پیامکی را که گیومهٔ فارسی (« ») و چند کاراکتر تایپوگرافی دیگر
// دارد تحویل نمی‌دهند و پیام فقط در صف سرویس می‌ماند (بررسی‌شده روی خط
// 30002108027171: متن ساده رسید، متن با « » نرسید). قبل از ارسال، کاراکترها به
// شکل ساده و استاندارد درمی‌آیند؛ نیم‌فاصله دست‌نخورده می‌ماند چون مشکلی ندارد.
export function sanitizeSmsText(input) {
  return String(input || '')
    .replace(/[\u00AB\u00BB\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    // نشانه‌های جهت متن (LRM/RLM و کنترل‌های جهت‌دهی) در پیامک دیده نمی‌شوند و
    // بعضی درگاه‌ها را حساس می‌کنند.
    .replace(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// وضعیت تحویل یک پیام: null یعنی هنوز در صف، 1 یعنی به گوشی رسیده.
// برای پیگیری شکست‌هایی مثل کاراکتر نامعتبر استفاده می‌شود؛ هرگز throw نمی‌کند.
export async function smsDeliveryState(messageId) {
  if (!process.env.SMS_IR_API_KEY || !messageId) return null;
  try {
    const res = await fetch(`https://api.sms.ir/v1/send/${messageId}`, {
      headers: { Accept: 'application/json', 'x-api-key': process.env.SMS_IR_API_KEY },
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => null);
    return data?.data?.deliveryState ?? null;
  } catch {
    return null;
  }
}

// ارسال یک پیامک متنی به یک شماره. هرگز throw نمی‌ک؛ نتیجه را برمی‌گرداند.
export async function sendTextSms(mobile, text) {
  if (!isTextSmsConfigured()) return { delivered: false, reason: 'not_configured' };
  const body = sanitizeSmsText(text);
  if (!mobile || !body) return { delivered: false, reason: 'empty' };

  try {
    const res = await fetch(BULK_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-key': process.env.SMS_IR_API_KEY,
      },
      body: JSON.stringify({
        lineNumber: Number(process.env.SMS_IR_LINE_NUMBER),
        messageText: body,
        mobiles: [String(mobile)],
      }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data && data.status === 1) {
      return { delivered: true, packId: data.data?.packId, messageId: data.data?.messageIds?.[0] };
    }
    return { delivered: false, reason: 'provider_error', detail: data?.message || res.status };
  } catch (err) {
    return { delivered: false, reason: 'network_error', detail: String(err?.message || err) };
  }
}
