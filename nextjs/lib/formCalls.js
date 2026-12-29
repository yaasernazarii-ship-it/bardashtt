// گزارش تماس و پیگیریِ ثبت‌نام‌ها — گزینه‌ها و توابع مشترک کلاینت/سرور.
// این فایل عمداً هیچ ماژول Node وارد نمی‌کند تا هم در کامپوننت کلاینت و هم در
// APIهای سرور قابل استفاده باشد و برچسب‌ها یک‌جا تعریف شده باشند.

export const CALL_RESULTS = [
  { key: 'answered', label: 'صحبت شد', tone: 'ok' },
  { key: 'no_answer', label: 'پاسخ نداد', tone: 'muted' },
  { key: 'registered', label: 'ثبت‌نام نهایی', tone: 'done' },
  { key: 'not_interested', label: 'منصرف شد', tone: 'off' },
];

export const CALL_RESULT_MAP = Object.fromEntries(CALL_RESULTS.map((r) => [r.key, r]));

// نتیجه‌هایی که پرونده را می‌بندند و پیش‌فرض «بدون پیگیری بعدی» می‌گیرند.
export const CLOSED_RESULTS = new Set(['registered', 'not_interested']);

export const CALL_KIND_LABEL = { call: 'تماس', followup: 'پیگیری' };

export const NOTE_MAX = 2000;
export const NAME_MAX = 120;

// کلید روز به وقت تهران مثل YYYY-MM-DD. مقایسهٔ تاریخ‌ها رشته‌ای است تا
// منطقهٔ زمانی مرورگرِ کارشناس روی «امروز/عقب‌افتاده» اثر نگذارد.
const dayKeyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function tehranDayKey(date = new Date()) {
  return dayKeyFmt.format(date instanceof Date ? date : new Date(date));
}

export function isDayKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// جابه‌جایی روز روی کلید YYYY-MM-DD (با UTC ظهر تا تغییر ساعت روزنه نسازد).
export function addDays(dayKey, days) {
  const [y, m, d] = String(dayKey).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12));
  return dt.toISOString().slice(0, 10);
}

// نمایش کوتاه تاریخ شمسی از کلید روز، مثل «۳۰ آذر».
const shortDayFmt = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran', month: 'long', day: 'numeric',
});
const fullDayFmt = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran', weekday: 'long', month: 'long', day: 'numeric',
});

function dayKeyToDate(dayKey) {
  return new Date(`${dayKey}T12:00:00Z`);
}

export function shortDay(dayKey) {
  if (!isDayKey(dayKey)) return '';
  return shortDayFmt.format(dayKeyToDate(dayKey));
}

export function fullDay(dayKey) {
  if (!isDayKey(dayKey)) return '';
  return fullDayFmt.format(dayKeyToDate(dayKey));
}

// برچسب نسبی برای تاریخ پیگیری: امروز/فردا/دیروز یا تاریخ شمسی کوتاه.
export function relativeDay(dayKey, todayKey = tehranDayKey()) {
  if (!isDayKey(dayKey)) return '';
  if (dayKey === todayKey) return 'امروز';
  if (dayKey === addDays(todayKey, 1)) return 'فردا';
  if (dayKey === addDays(todayKey, -1)) return 'دیروز';
  return shortDay(dayKey);
}

// وضعیت پرونده از روی آخرین گزارش.
// key: none | overdue | today | scheduled | closed | done
export function callStatus(call, todayKey = tehranDayKey()) {
  if (!call) return { key: 'none', label: 'بدون گزارش' };
  const next = call.nextFollowUpOn;
  if (isDayKey(next)) {
    if (next < todayKey) {
      const days = Math.round((dayKeyToDate(todayKey) - dayKeyToDate(next)) / 86400000);
      return { key: 'overdue', label: days > 0 ? `پیگیری عقب‌افتاده (${days.toLocaleString('fa-IR')} روز)` : 'پیگیری عقب‌افتاده', next };
    }
    if (next === todayKey) return { key: 'today', label: 'پیگیری امروز', next };
    return { key: 'scheduled', label: `پیگیری ${shortDay(next)}`, next };
  }
  if (call.result === 'registered') return { key: 'done', label: 'ثبت‌نام نهایی' };
  if (call.result === 'not_interested') return { key: 'closed', label: 'منصرف شد' };
  return { key: 'closed', label: 'بدون پیگیری' };
}

// اعتبارسنجی ورودی گزارش. خروجی: { value } یا { error }.
// kind را کلاینت نمی‌فرستد؛ سرور بر اساس سابقه (اولین گزارش = تماس، بعدی = پیگیری)
// تعیین می‌کند مگر اینکه صریح داده شود.
export function sanitizeCallInput(body, { allowKind = false } = {}) {
  const src = body && typeof body === 'object' ? body : {};
  const result = String(src.result ?? 'answered');
  if (!CALL_RESULT_MAP[result]) return { error: 'نتیجهٔ تماس معتبر نیست.' };

  const note = String(src.note ?? '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim().slice(0, NOTE_MAX);

  let nextFollowUpOn = src.nextFollowUpOn;
  if (nextFollowUpOn === undefined || nextFollowUpOn === null || nextFollowUpOn === '') nextFollowUpOn = null;
  else {
    nextFollowUpOn = String(nextFollowUpOn);
    if (!isDayKey(nextFollowUpOn)) return { error: 'تاریخ پیگیری معتبر نیست.' };
    // تاریخ خیلی دور یا گذشتهٔ دور احتمالاً اشتباه تایپی است؛ گذشتهٔ نزدیک را
    // می‌پذیریم (ثبت گزارش دیرهنگام) اما بیش از یک سال جلو/عقب را نه.
    const today = tehranDayKey();
    if (nextFollowUpOn < addDays(today, -365) || nextFollowUpOn > addDays(today, 366)) {
      return { error: 'تاریخ پیگیری خارج از بازهٔ مجاز است.' };
    }
  }

  // «ثبت‌نام نهایی» و «منصرف شد» پرونده را می‌بندند؛ تاریخ پیگیری بعدی نمی‌گیرند.
  if (CLOSED_RESULTS.has(result)) nextFollowUpOn = null;

  if (!note && !nextFollowUpOn && result === 'answered') {
    return { error: 'برای گزارش، یادداشت کوتاه یا تاریخ پیگیری بعدی را بنویسید.' };
  }

  const value = { result, note, nextFollowUpOn };
  if (allowKind) {
    const kind = String(src.kind ?? 'call');
    if (kind !== 'call' && kind !== 'followup') return { error: 'نوع گزارش معتبر نیست.' };
    value.kind = kind;
  }
  return { value };
}

// خلاصهٔ آخرین گزارش برای فهرست ثبت‌نام‌ها و خروجی اکسل.
export function callSummary(call) {
  if (!call) return null;
  return {
    kind: call.kind,
    result: call.result,
    nextFollowUpOn: call.nextFollowUpOn || null,
    createdAt: call.createdAt instanceof Date ? call.createdAt.toISOString() : call.createdAt,
  };
}
