import { randomBytes } from 'crypto';
import { normalizeInstallments, normalizeIntervalDays } from './installments';

// انواع فیلد پشتیبانی‌شده در فرم‌ساز. برچسب‌ها در پنل و صفحهٔ عمومی از همین‌جا خوانده می‌شوند
// تا هر دو طرف همیشه یک فهرست داشته باشند.
export const FIELD_TYPES = [
  { type: 'text', label: 'متن کوتاه' },
  { type: 'textarea', label: 'متن بلند' },
  { type: 'email', label: 'ایمیل' },
  { type: 'tel', label: 'شمارهٔ تماس' },
  { type: 'number', label: 'عدد' },
  { type: 'date', label: 'تاریخ' },
  { type: 'select', label: 'انتخاب از فهرست' },
  { type: 'radio', label: 'تک‌گزینه‌ای' },
  { type: 'checkbox', label: 'چندگزینه‌ای' },
  { type: 'image', label: 'آپلود عکس' },
];

const TYPE_SET = new Set(FIELD_TYPES.map((t) => t.type));
const CHOICE_TYPES = new Set(['select', 'radio', 'checkbox']);

export const MAX_FIELDS = 40;
export const MAX_OPTIONS = 30;

const LIMITS = { text: 500, textarea: 5000, email: 200, tel: 30, number: 20, date: 10, select: 200, radio: 200, checkbox: 200, image: 300 };

// عکسِ آپلودشده با مسیر داخلی /media/ ذخیره می‌شود؛ هر نشانی دیگری (مثلاً ورودی
// دستیِ کاربر) پذیرفته نمی‌شود تا محتوای فرم به بیرون ارجاع ندهد.
const UPLOADED_IMAGE = /^\/media\/[A-Za-z0-9._-]+$/;

function clean(value, max) {
  return String(value ?? '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

// ارقام فارسی و عربی را به لاتین برمی‌گرداند. ورودی کاربر ممکن است با هر زبانی
// از جمله صفحه‌کلید فارسی تایپ شود؛ ذخیره همیشه یک شکل است تا جست‌وجو و تماس ساده بماند.
export function toLatinDigits(input) {
  return String(input ?? '').replace(/[۰-۹٠-٩]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

// شمارهٔ تماس را به شکل یکدست لاتین درمی‌آورد: ارقام فارسی/عربی، فاصله، خط تیره و
// پرانتز حذف می‌شوند و ۰۰۹۸ و +۹۸ و ۹۸ به شکل ۰۹ آغاز می‌شوند.
// خروجی یا شمارهٔ معتبر است یا null.
export function normalizePhone(value) {
  let digits = toLatinDigits(value).replace(/[^\d+]/g, '');
  if (!digits) return null;
  const plus = digits.startsWith('+');
  digits = digits.replace(/\+/g, '');
  if (digits.startsWith('0098')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('98') && digits.length >= 12) digits = '0' + digits.slice(2);
  else if (digits.startsWith('9') && digits.length === 10) digits = '0' + digits;
  if (/^0\d{10}$/.test(digits)) return digits;
  if (plus && /^\d{10,15}$/.test(digits)) return `+${digits}`;
  return null;
}

// شناسهٔ کوتاهِ لاتین برای آدرس فرم؛ مدیر می‌تواند بعداً عوضش کند.
export function randomSlug() {
  return randomBytes(5).toString('hex');
}

export function normalizeSlug(value) {
  const slug = String(value ?? '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{2,47}$/.test(slug) ? slug : null;
}

// فیلدهای ارسالی از پنل را به ساختار قابل‌اعتماد تبدیل می‌کند؛ هر فیلد نامعتبر کل ورودی را رد می‌کند
// تا فرم با نیم‌ساختار ذخیره نشود.
export function sanitizeFields(input) {
  if (!Array.isArray(input) || input.length > MAX_FIELDS) return null;
  const result = [];
  const seen = new Set();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') return null;
    const type = String(raw.type ?? '');
    if (!TYPE_SET.has(type)) return null;
    const label = clean(raw.label, 200);
    if (!label) return null;
    let id = String(raw.id ?? '').trim();
    if (!/^[a-z0-9_-]{4,40}$/i.test(id) || seen.has(id)) id = `f_${randomBytes(4).toString('hex')}`;
    seen.add(id);
    const field = {
      id,
      type,
      label,
      required: raw.required === true,
    };
    const placeholder = clean(raw.placeholder, 200);
    if (placeholder) field.placeholder = placeholder;
    const help = clean(raw.help, 300);
    if (help) field.help = help;
    if (CHOICE_TYPES.has(type)) {
      const options = Array.isArray(raw.options)
        ? raw.options.map((o) => clean(o, 200)).filter(Boolean).slice(0, MAX_OPTIONS)
        : [];
      if (options.length < 2) return null;
      field.options = Array.from(new Set(options));
    }
    if (type === 'number') {
      const min = Number(raw.min);
      const max = Number(raw.max);
      if (Number.isFinite(min)) field.min = min;
      if (Number.isFinite(max)) field.max = max;
    }
    result.push(field);
  }
  return result;
}

// پاسخ ارسالی کاربر را با تعریف فیلدها می‌سنجد. خروجی: { data, errors }
// errors: { [fieldId]: 'پیام خطا' } تا کلاینت بتواند خطا را کنار همان فیلد نشان دهد.
export function validateSubmission(fields, body) {
  const data = {};
  const errors = {};
  const source = body && typeof body === 'object' ? body : {};

  for (const field of fields) {
    const raw = source[field.id];
    const max = LIMITS[field.type] ?? 500;

    if (field.type === 'checkbox') {
      const list = Array.isArray(raw) ? raw.map((v) => clean(v, 200)).filter(Boolean) : [];
      const allowed = new Set(field.options || []);
      if (list.some((v) => !allowed.has(v))) {
        errors[field.id] = 'گزینهٔ انتخاب‌شده معتبر نیست.';
        continue;
      }
      if (field.required && list.length === 0) {
        errors[field.id] = 'این بخش الزامی است.';
        continue;
      }
      if (list.length) data[field.id] = list;
      continue;
    }

    const value = clean(raw, max);
    if (!value) {
      if (field.required) errors[field.id] = 'این بخش الزامی است.';
      continue;
    }

    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      errors[field.id] = 'نشانی ایمیل معتبر نیست.';
      continue;
    }
    if (field.type === 'tel') {
      // هر شکل ورودی (فارسی، عربی، با فاصله یا +۹۸) پذیرفته و به یک شکل لاتین ذخیره می‌شود.
      const phone = normalizePhone(value);
      if (!phone) {
        errors[field.id] = 'شمارهٔ تماس معتبر نیست.';
        continue;
      }
      data[field.id] = phone;
      continue;
    }
    if (field.type === 'number') {
      const text = toLatinDigits(value).trim();
      const num = Number(text);
      if (!Number.isFinite(num)) {
        errors[field.id] = 'عدد معتبر وارد کنید.';
        continue;
      }
      if (typeof field.min === 'number' && num < field.min) {
        errors[field.id] = `عدد نباید کمتر از ${field.min} باشد.`;
        continue;
      }
      if (typeof field.max === 'number' && num > field.max) {
        errors[field.id] = `عدد نباید بیشتر از ${field.max} باشد.`;
        continue;
      }
      // کد ملی و کد پستی با صفر شروع می‌شوند؛ اگر عدد را به Number تبدیل و ذخیره کنیم
      // صفر اولش می‌افتد و کد ناقص می‌شود. پس هر عددی که صفرِ ابتدایی دارد رشته می‌ماند.
      data[field.id] = /^0\d/.test(text) ? text : num;
      continue;
    }
    if (field.type === 'image') {
      if (!UPLOADED_IMAGE.test(value)) {
        errors[field.id] = 'عکس را دوباره بارگذاری کنید.';
        continue;
      }
      data[field.id] = value;
      continue;
    }
    if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      errors[field.id] = 'تاریخ معتبر نیست.';
      continue;
    }
    if (CHOICE_TYPES.has(field.type) && !(field.options || []).includes(value)) {
      errors[field.id] = 'گزینهٔ انتخاب‌شده معتبر نیست.';
      continue;
    }
    data[field.id] = value;
  }

  return { data, errors };
}

// خروجی CSV برای اکسل: BOM برای فارسی، و پیشوند «'» جلوی سلول‌هایی که می‌توانند فرمول باشند.
// پوستر/تصویر فرم: یا فایل آپلودشدهٔ خودمان (/media/...) یا نشانی کامل https.
export function sanitizeImageUrl(value) {
  const v = clean(value, 500);
  if (!v) return null;
  if (UPLOADED_IMAGE.test(v)) return v;
  return /^https:\/\//i.test(v) ? v : null;
}

// نامِ پاسخ‌دهنده برای متن پیامک: اولین فیلد متنی که مقدار دارد. اگر فرم فیلد
// نام نداشته باشد، رشتهٔ خالی برمی‌گردد تا متن پیامک بدون نام هم خوانا بماند.
export function responseName(fields, data) {
  for (const field of Array.isArray(fields) ? fields : []) {
    if (!field || !['text', 'textarea'].includes(field.type)) continue;
    const value = data?.[field.id];
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 80);
  }
  return '';
}

// تنظیمات پرداخت فرم. مبلغ به تومان ذخیره می‌شود و حداقلِ درگاه (۱۰۰۰ تومان)
// رعایت می‌شود؛ مبلغ نامعتبر یعنی پرداخت خاموش، نه فرم خراب.
export function sanitizePayment(input = {}) {
  const enabled = input?.paymentEnabled === true;
  const amount = Math.round(Number(input?.paymentAmount));
  const valid = Number.isFinite(amount) && amount >= 1000 && amount <= 500000000;
  return {
    paymentEnabled: enabled && valid,
    paymentAmount: enabled && valid ? amount : null,
    paymentTitle: clean(input?.paymentTitle, 120) || null,
    paymentOptional: input?.paymentOptional === true,
    paymentInstallments: normalizeInstallments(input?.paymentInstallments),
    paymentIntervalDays: normalizeIntervalDays(input?.paymentIntervalDays),
  };
}

// شمارهٔ موبایلِ پاسخ‌دهنده: اول فیلد «شمارهٔ تماس»، و اگر فرم چنین فیلدی نداشت
// هر فیلد متنیِ دیگری که برچسبش به موبایل/تلفن/شماره اشاره دارد و مقدارش شمارهٔ
// معتبر است. این‌طور فرم‌های قدیمی که شماره را در فیلد متنی می‌گیرند هم پیامک می‌گیرند.
const PHONE_LABEL = /(موبایل|همراه|تلفن|تماس|شماره تلفن|شماره همراه|phone|mobile|tel)/i;

export function responseMobile(fields, data) {
  const list = Array.isArray(fields) ? fields : [];
  const isPhone = (f) => !!f
    && (f.type === 'tel' || (f.type === 'text' && PHONE_LABEL.test(String(f.label || ''))));

  for (const field of list) {
    if (!isPhone(field)) continue;
    const digits = normalizePhone(data?.[field.id]);
    if (digits && digits.startsWith('0')) return digits;
  }
  return null;
}

export function responsesCsv(fields, responses, { site, calls } = {}) {
  const cell = (value) => {
    const text = Array.isArray(value) ? value.join('، ') : String(value ?? '');
    return `"${(/^[=+\-@\t\r]/.test(text) ? "'" : '') + text.replace(/"/g, '""')}"`;
  };
  const PAY = { pending: 'در انتظار پرداخت', paid: 'پرداخت شد', canceled: 'لغو شد', failed: 'ناموفق' };
  const RESULT = { answered: 'صحبت شد', no_answer: 'پاسخ نداد', registered: 'ثبت‌نام نهایی', not_interested: 'منصرف شد' };
  // تاریخ پیگیری در دیتابیس میلادی (YYYY-MM-DD) است؛ در خروجی اکسل شمسی نوشته شود.
  const jDay = (dayKey) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dayKey || ''))) return dayKey || '';
    return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString('fa-IR', {
      timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric',
    });
  };
  const withPayment = responses.some((r) => r.paymentStatus && r.paymentStatus !== 'none');
  const callOf = (r) => (calls && calls.get ? calls.get(r.id) : null) || null;
  const withCalls = !!calls && responses.some((r) => callOf(r));
  const header = [
    'تاریخ ثبت',
    ...fields.map((f) => f.label),
    ...(withPayment ? ['وضعیت پرداخت', 'مبلغ (تومان)', 'شمارهٔ پیگیری'] : []),
    ...(withCalls ? ['آخرین نتیجهٔ تماس', 'تاریخ پیگیری بعدی'] : []),
  ];
  const rows = responses.map((r) => {
    const data = r.data && typeof r.data === 'object' ? r.data : {};
    const call = callOf(r);
    return [
      new Date(r.createdAt).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }),
      ...fields.map((f) => {
        const value = data[f.id] ?? '';
        // نشانی عکس نسبی است؛ در اکسل باید کامل باشد تا باز شود.
        return f.type === 'image' && value && site ? `${site}${value}` : value;
      }),
      ...(withPayment
        ? [PAY[r.paymentStatus] || r.paymentStatus || '', r.paymentAmount ?? '', r.gatewayRefId || '']
        : []),
      ...(withCalls
        ? [call ? (RESULT[call.result] || call.result || '') : '', call && call.nextFollowUpOn ? jDay(call.nextFollowUpOn) : '']
        : []),
    ];
  });
  return '﻿' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}
