// ارسال پیامک تأیید خرید به خودِ خریدار.
// متنِ پیامک از «متن‌های سایت» خوانده می‌شود تا مدیر بتواند بدون تغییر کد ویرایشش کند.
// عمداً خطا را به بالادست پرتاب نمی‌کند تا مسیر پرداخت هرگز مختل نشود.
import { sendTextSms, isTextSmsConfigured } from './sms';
import { loadContent } from './siteContent';
import { normalizePhone } from './auth';

const money = (n) => Number(n || 0).toLocaleString('fa-IR');

const PLACEHOLDERS = {
  '{نام}': 'name',
  '{عنوان}': 'title',
  '{تعداد}': 'quantity',
  '{مبلغ}': 'amount',
  '{کدپیگیری}': 'refId',
};

function fillTemplate(template, vars) {
  let out = String(template || '');
  for (const [token, field] of Object.entries(PLACEHOLDERS)) {
    out = out.split(token).join(vars[field] ?? '');
  }
  // اگر مقدارِ یک جای‌نگهدار خالی بود، خطِ «برچسب:» بی‌مقدار نباید در پیامک بماند.
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line && !/^[^:：]{1,30}[:：]$/.test(line))
    .join('\n');
}

/**
 * @param {'book'|'course'} kind نوع خرید؛ متنِ متناظر از پنل خوانده می‌شود.
 */
export async function sendPurchaseSms({ kind, phone, name, title, amount, quantity, refId }) {  try {
    if (!isTextSmsConfigured()) return { delivered: false, reason: 'not_configured' };

    const mobile = normalizePhone(phone);
    if (!mobile) return { delivered: false, reason: 'invalid_phone' };

    const t = await loadContent();
    if (String(t('purchaseSms.enabled') || '').trim() === 'خاموش') {
      return { delivered: false, reason: 'disabled' };
    }

    const text = fillTemplate(t(kind === 'book' ? 'purchaseSms.book' : 'purchaseSms.course'), {
      name: String(name || '').trim(),
      title: String(title || '').trim(),
      quantity: quantity ? money(quantity) : '',
      amount: money(amount),
      refId: refId ? String(refId) : '',
    });
    if (!text) return { delivered: false, reason: 'empty_template' };

    const result = await sendTextSms(mobile, text);
    if (result.delivered) {
      console.log('purchase sms sent:', kind, mobile.slice(-4).padStart(7, '*'), `id=${result.messageId || result.packId || '-'}`);
    } else {
      console.error('purchase sms failed:', result.reason, result.detail || '');
    }
    return result;
  } catch (err) {
    console.error('sendPurchaseSms failed:', err?.message || err);
    return { delivered: false, reason: 'error' };
  }
}

// پیامک «فاکتور پرداخت» برای پرداختی که هنوز تسویه نشده است؛ لینک پرداخت را
// می‌فرستد تا هنرجو از همان‌جا پرداخت کند. وقتی مدیر پرداخت را «دریافت‌شده»
// ثبت می‌کند، به‌جای این، پیامک تأیید خرید (sendPurchaseSms) می‌رود.
export async function sendPaymentLinkSms({ phone, name, title, amount, link }) {
  try {
    if (!isTextSmsConfigured()) return { delivered: false, reason: 'not_configured' };

    const mobile = normalizePhone(phone);
    if (!mobile) return { delivered: false, reason: 'invalid_phone' };

    const t = await loadContent();
    if (String(t('purchaseSms.enabled') || '').trim() === 'خاموش') {
      return { delivered: false, reason: 'disabled' };
    }

    const text = fillTemplate(t('purchaseSms.paymentLink'), {
      name: String(name || '').trim(),
      title: String(title || '').trim(),
      amount: money(amount),
      refId: String(link || ''),
    });
    if (!text) return { delivered: false, reason: 'empty_template' };

    const result = await sendTextSms(mobile, text);
    if (result.delivered) {
      console.log('payment link sms sent:', mobile.slice(-4).padStart(7, '*'), `id=${result.messageId || result.packId || '-'}`);
    } else {
      console.error('payment link sms failed:', result.reason, result.detail || '');
    }
    return result;
  } catch (err) {
    console.error('sendPaymentLinkSms failed:', err?.message || err);
    return { delivered: false, reason: 'error' };
  }
}
