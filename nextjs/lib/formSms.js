// پیامک تأیید پس از ثبت فرم سایت، به شماره‌ای که خودِ پاسخ‌دهنده وارد کرده است.
// متن‌ها از «متن‌های سایت» خوانده می‌شوند تا مدیر بدون تغییر کد ویرایششان کند.
// مثل پیامک خرید، هرگز خطا را به بالادست پرتاب نمی‌کند تا ثبت فرم و پرداخت مختل نشوند.
import { sendTextSms, sendTemplateSms, isTextSmsConfigured } from './sms';
import { loadContent } from './siteContent';
import { normalizePhone } from './auth';

const money = (n) => Number(n || 0).toLocaleString('fa-IR');

// سرویس قالب SMS.IR مقدار هر پارامتر را حداکثر ۲۵ کاراکتر می‌پذیرد؛ مقدار بلندتر کل
// ارسال را با «طول رشته مقدار پارامتر بیش از حد مجاز» رد می‌کرد و پیامک به متن آزاد
// می‌افتاد. پس هر پارامتر را از پیش کوتاه می‌کنیم تا پیامک از مسیر قالب برود.
const clipParam = (value, max = 25) => {
  const v = String(value ?? '').replace(/\s+/g, ' ').trim();
  return v.length > max ? `${v.slice(0, max - 1).trimEnd()}…` : v;
};

const PLACEHOLDERS = {
  '{نام}': 'name',
  '{فرم}': 'form',
  '{مبلغ}': 'amount',
  '{کدپیگیری}': 'refId',
};

function fillTemplate(template, vars) {
  let out = String(template || '');
  for (const [token, field] of Object.entries(PLACEHOLDERS)) {
    out = out.split(token).join(vars[field] ?? '');
  }
  // خط‌های بی‌مقدار (مثل «کد پیگیری:» بدون شماره) نباید در پیامک بمانند.
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line && !/^[^:：]{1,30}[:：]$/.test(line))
    .join('\n');
}

/**
 * @param {'submitted'|'paid'} kind نوع پیام: ثبت فرم یا پرداخت موفق.
 * @returns {{ delivered: boolean, reason?: string }}
 */
export async function sendFormSms({ kind = 'submitted', phone, name, form, workshop, amount, refId }) {
  try {
    if (!isTextSmsConfigured()) return { delivered: false, reason: 'not_configured' };

    const mobile = normalizePhone(phone);
    if (!mobile) return { delivered: false, reason: 'invalid_phone' };

    const t = await loadContent();
    if (String(t('formSms.enabled') || '').trim() === 'خاموش') {
      return { delivered: false, reason: 'disabled' };
    }

    const person = String(name || '').trim() || 'دوست';
    // نام ورکشاپ: مقدار اختصاصی فرم، وگرنه عنوان فرم. متن آزاد هم از همین استفاده می‌کند.
    const workshopText = String(workshop || '').trim() || String(form || 'ورکشاپ').trim();

    // مسیر ترجیحی: قالب مصوب پنل SMS.IR. متنِ قالب از پیش تأیید شده است، پس
    // اپراتور آن را مثل پیامک تبلیغاتی فیلتر نمی‌کند و تحویل‌پذیری‌اش بالاتر است.
    // پیامک پرداخت (که مبلغ و کد پیگیری دارد) فقط اگر قالب جداگانه‌ای تنظیم شده باشد
    // از قالب استفاده می‌کند؛ وگرنه با متن آزاد می‌رود.
    const templateId = kind === 'paid'
      ? String(t('formSms.paidTemplateId') || '').trim()
      : String(t('formSms.templateId') || '').trim();

    let result;
    if (/^\d{4,10}$/.test(templateId)) {
      // قالب «ثبت نام ورکشاپ» دو پارامتر دارد؛ اگر قالبی فقط FULLNAME داشته باشد،
      // فرستادن پارامتر اضافه مشکلی ایجاد نمی‌کند و سرویس آن را نادیده می‌گیرد.
      result = await sendTemplateSms(mobile, templateId, [
        { name: 'FULLNAME', value: clipParam(person) },
        { name: 'WORKSHOP', value: clipParam(workshopText) },
      ]);
      if (result.delivered) {
        console.log('form sms sent:', kind, mobile.slice(-4).padStart(7, '*'), `template=${templateId}`, `id=${result.messageId || '-'}`);
        return result;
      }
      // قالب رد شد (مثلاً موقتاً غیرفعال)؛ متن آزاد شانس دیگری دارد.
      console.error('form sms template failed:', result.reason, result.detail || '');
    }

    const text = fillTemplate(t(kind === 'paid' ? 'formSms.paid' : 'formSms.submitted'), {
      name: String(name || '').trim(),
      form: workshopText,
      amount: amount ? money(amount) : '',
      refId: refId ? String(refId) : '',
    });
    if (!text) return { delivered: false, reason: 'empty_template' };

    result = await sendTextSms(mobile, text);
    if (result.delivered) {
      // یک خط کوتاه برای پیگیری: مشخص است کدام فرم و چه زمانی پیامک رفت.
      console.log('form sms sent:', kind, mobile.slice(-4).padStart(7, '*'), `(${text.length} chars)`, `id=${result.messageId || '-'}`);
    } else {
      console.error('form sms failed:', result.reason, result.detail || '');
    }
    return result;
  } catch (err) {
    console.error('sendFormSms failed:', err?.message || err);
    return { delivered: false, reason: 'error' };
  }
}
