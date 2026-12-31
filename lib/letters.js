// ثابت‌ها و کمک‌تابع‌های مشترک «اتوماسیون نامه‌نگاری اداری».
// این فایل عمداً به prisma وابسته نیست تا هم سرور و هم کامپوننت‌های کلاینت بتوانند
// از برچسب‌ها و تبدیل تاریخ شمسی استفاده کنند.

export const LETTER_KINDS = [
  { key: 'incoming', label: 'وارده', description: 'نامه‌ای که از بیرون سازمان دریافت شده' },
  { key: 'outgoing', label: 'صادره', description: 'نامه‌ای که از سازمان به بیرون ارسال می‌شود' },
  { key: 'internal', label: 'داخلی', description: 'مکاتبهٔ درون‌سازمانی بین واحدها و کارکنان' },
];
export const KIND_LABEL = { incoming: 'وارده', outgoing: 'صادره', internal: 'داخلی' };
export const KIND_PREFIX = { incoming: 'و', outgoing: 'ص', internal: 'د' };

export const DOC_TYPES = [
  { key: 'letter', label: 'نامه' },
  { key: 'circular', label: 'بخشنامه' },
  { key: 'directive', label: 'ابلاغیه' },
  { key: 'instruction', label: 'دستورالعمل' },
  { key: 'report', label: 'گزارش' },
  { key: 'minutes', label: 'صورت‌جلسه' },
  { key: 'notice', label: 'اطلاعیه' },
  { key: 'invitation', label: 'دعوت‌نامه' },
  { key: 'other', label: 'سایر' },
];
export const DOC_TYPE_LABEL = Object.fromEntries(DOC_TYPES.map((d) => [d.key, d.label]));

export const STATUSES = [
  { key: 'draft', label: 'پیش‌نویس', tone: 'muted' },
  { key: 'registered', label: 'ثبت‌شده', tone: 'blue' },
  { key: 'in_progress', label: 'در جریان', tone: 'gold' },
  { key: 'pending_signature', label: 'در انتظار امضا', tone: 'gold' },
  { key: 'signed', label: 'امضاشده', tone: 'green' },
  { key: 'dispatched', label: 'ارسال‌شده', tone: 'green' },
  { key: 'answered', label: 'پاسخ داده‌شده', tone: 'green' },
  { key: 'archived', label: 'بایگانی‌شده', tone: 'dark' },
  { key: 'canceled', label: 'لغوشده', tone: 'red' },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label]));
export const STATUS_TONE = Object.fromEntries(STATUSES.map((s) => [s.key, s.tone]));

export const PRIORITIES = [
  { key: 'normal', label: 'عادی' },
  { key: 'urgent', label: 'فوری' },
  { key: 'very_urgent', label: 'خیلی فوری' },
  { key: 'instant', label: 'آنی' },
];
export const PRIORITY_LABEL = Object.fromEntries(PRIORITIES.map((p) => [p.key, p.label]));

export const CONFIDENTIALITIES = [
  { key: 'normal', label: 'عادی' },
  { key: 'confidential', label: 'محرمانه' },
  { key: 'secret', label: 'خیلی محرمانه' },
];
export const CONFIDENTIALITY_LABEL = Object.fromEntries(CONFIDENTIALITIES.map((c) => [c.key, c.label]));

export const DELIVERY_METHODS = [
  { key: 'in_person', label: 'حضوری' },
  { key: 'post', label: 'پست' },
  { key: 'courier', label: 'پیک' },
  { key: 'email', label: 'ایمیل' },
  { key: 'fax', label: 'فکس' },
  { key: 'system', label: 'سامانه' },
  { key: 'other', label: 'سایر' },
];
export const DELIVERY_LABEL = Object.fromEntries(DELIVERY_METHODS.map((d) => [d.key, d.label]));

export const COUNTERPARTY_TYPES = [
  { key: 'organization', label: 'سازمان/اداره' },
  { key: 'government', label: 'دستگاه دولتی' },
  { key: 'company', label: 'شرکت' },
  { key: 'person', label: 'شخص' },
  { key: 'other', label: 'سایر' },
];
export const COUNTERPARTY_TYPE_LABEL = Object.fromEntries(COUNTERPARTY_TYPES.map((c) => [c.key, c.label]));

export const RECIPIENT_KINDS = [
  { key: 'to', label: 'به' },
  { key: 'cc', label: 'رونوشت' },
  { key: 'bcc', label: 'رونوشت پنهان' },
];
export const RECIPIENT_KIND_LABEL = Object.fromEntries(RECIPIENT_KINDS.map((r) => [r.key, r.label]));

export const SIGN_ROLES = [
  { key: 'paraph', label: 'پاراف' },
  { key: 'signer', label: 'امضاکننده' },
  { key: 'approver', label: 'تأییدکننده' },
];
export const SIGN_ROLE_LABEL = Object.fromEntries(SIGN_ROLES.map((s) => [s.key, s.label]));
export const SIGN_STATUS_LABEL = { pending: 'در انتظار', signed: 'امضا شد', rejected: 'رد شد' };

export const WORKFLOW_ACTIONS = [
  { key: 'review', label: 'بررسی' },
  { key: 'approve', label: 'تأیید' },
  { key: 'sign', label: 'امضا' },
  { key: 'execute', label: 'اجرا' },
  { key: 'inform', label: 'اطلاع' },
];
export const WORKFLOW_ACTION_LABEL = Object.fromEntries(WORKFLOW_ACTIONS.map((w) => [w.key, w.label]));
export const WORKFLOW_STATUS_LABEL = {
  pending: 'در انتظار',
  active: 'در حال اقدام',
  done: 'انجام شد',
  rejected: 'رد شد',
  skipped: 'رد شد از گردش',
};

export const REFERRAL_STATUSES = [
  { key: 'new', label: 'ارجاع جدید' },
  { key: 'seen', label: 'دیده شد' },
  { key: 'in_progress', label: 'در حال انجام' },
  { key: 'done', label: 'انجام شد' },
  { key: 'returned', label: 'برگشت داده شد' },
  { key: 'canceled', label: 'لغو شد' },
];
export const REFERRAL_STATUS_LABEL = Object.fromEntries(REFERRAL_STATUSES.map((r) => [r.key, r.label]));

export const EVENT_TYPE_LABEL = {
  created: 'ایجاد',
  registered: 'ثبت',
  updated: 'ویرایش',
  referred: 'ارجاع',
  referral_done: 'پاسخ ارجاع',
  workflow: 'گردش کار',
  signature: 'امضا',
  signed: 'امضاشده',
  dispatched: 'ارسال',
  archived: 'بایگانی',
  status: 'تغییر وضعیت',
  comment: 'یادداشت',
  attachment: 'پیوست',
  followup: 'پیگیری',
  reply: 'پاسخ',
  note: 'یادداشت داخلی',
  canceled: 'لغو',
};

export const LETTER_UNIT_ROLES = [
  { key: 'manager', label: 'مدیر واحد' },
  { key: 'secretariat', label: 'دبیرخانه' },
  { key: 'member', label: 'کارشناس' },
];

export const TEMPLATE_VARIABLES = [
  { key: '{{موضوع}}', label: 'موضوع نامه' },
  { key: '{{شماره}}', label: 'شماره نامه' },
  { key: '{{تاریخ}}', label: 'تاریخ نامه' },
  { key: '{{فرستنده}}', label: 'نام فرستنده' },
  { key: '{{گیرنده}}', label: 'نام گیرنده' },
  { key: '{{سازمان}}', label: 'نام سازمان' },
];

// ───────────────────────────── تاریخ شمسی ─────────────────────────────
// تبدیل میلادی↔شمسی بدون وابستگی به Intl تا روی هر محیطی یکسان کار کند.

const div = (a, b) => ~~(a / b);
const mod = (a, b) => a - ~~(a / b) * b;

function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
    + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d -= div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) - 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

const JAL_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
  1635, 2060, 2097, 2142, 2172, 2193, 2224, 2268, 2324, 2394,
  2456, 2508, 2548, 2584, 2634, 2674, 2704, 2744, 2788, 2816,
  2860, 2884, 2910, 2956, 2992, 3032, 3062, 3096, 3122, 3150,
  3178, 3212, 3242, 3274, 3310, 3346, 3378, 3410, 3442, 3478,
  3508, 3538, 3568, 3600, 3634, 3668, 3700, 3726, 3750, 3784,
  3828, 3858, 3888, 3922, 3956, 3990, 4024, 4058, 4092, 4126,
  4160, 4194, 4228, 4262, 4296, 4330, 4364, 4398, 4432, 4466,
  4500, 4534, 4568, 4602, 4636, 4670, 4704, 4738, 4772, 4806,
  4840, 4874, 4908, 4942, 4976, 5010, 5044, 5078, 5112, 5146,
  5180, 5214, 5248, 5282, 5316, 5350, 5384, 5418, 5452, 5486,
  5520, 5554, 5588, 5622, 5656, 5690, 5724, 5758, 5792, 5826,
  5860, 5894, 5928, 5962, 5996, 6030, 6064, 6098, 6132, 6166,
  6200, 6234, 6268, 6302, 6336, 6370, 6404, 6438, 6472, 6506,
  6540, 6574, 6608, 6642, 6676, 6710, 6744, 6778, 6812, 6846,
  6880, 6914, 6948, 6982, 7016, 7050, 7084, 7118, 7152, 7186,
  7220, 7254, 7288, 7322, 7356, 7390, 7424, 7458, 7492, 7526,
  7560, 7594, 7628, 7662, 7696, 7730, 7764, 7798, 7832, 7866,
  7900, 7934, 7968, 8002, 8036, 8070, 8104, 8138, 8172, 8206,
  8240, 8274, 8308, 8342, 8376,
];

function jalCal(jy, withoutLeap) {
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JAL_BREAKS[0];
  let jm = 0;
  let jump = 0;
  for (let i = 1; i < JAL_BREAKS.length; i += 1) {
    jm = JAL_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  let leap = 0;
  if (!withoutLeap) {
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
  }
  return { leap, gy, march };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy, true);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy, false);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
}

export function toJalali(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return { jy: 0, jm: 0, jd: 0 };
  return d2j(g2d(d.getFullYear(), d.getMonth() + 1, d.getDate()));
}

export function jalaliFromIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return { jy: 0, jm: 0, jd: 0 };
  return d2j(g2d(Number(m[1]), Number(m[2]), Number(m[3])));
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export function faDigits(value) {
  return String(value ?? '').replace(/[0-9]/g, (c) => FA_DIGITS[Number(c)]);
}

export function enDigits(value) {
  return String(value ?? '').replace(/[۰-۹]/g, (c) => String(FA_DIGITS.indexOf(c))).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
}

export const SHAMSI_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];

// تاریخ YYYY-MM-DD میلادی → «۲۹ آذر ۱۴۰۵»
export function formatShamsi(iso, { withDay = true } = {}) {
  const { jy, jm, jd } = jalaliFromIso(iso);
  if (!jy) return '';
  const month = SHAMSI_MONTHS[Math.max(0, Math.min(11, jm - 1))];
  return withDay ? `${faDigits(jd)} ${month} ${faDigits(jy)}` : `${month} ${faDigits(jy)}`;
}

export function formatShamsiShort(iso) {
  const { jy, jm, jd } = jalaliFromIso(iso);
  if (!jy) return '';
  return `${faDigits(String(jy))}/${faDigits(String(jm).padStart(2, '0'))}/${faDigits(String(jd).padStart(2, '0'))}`;
}

// امروز به وقت تهران به شکل YYYY-MM-DD میلادی
export function tehranDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function shamsiYearOf(iso) {
  if (iso) return jalaliFromIso(iso).jy;
  return toJalali(new Date()).jy;
}

const pad = (n, len) => String(n).padStart(len, '0');

// شماره ثبت سالانه دفتر اندیکاتور: «۱۴۰۵/۰۰۰۱۲»
export function formatRegisterNo(year, seq) {
  return `${year}/${pad(seq, 5)}`;
}

// شماره اندیکاتور: وارده «و ۱۴۰۵/۰۰۱۲»، صادره «ص ۱۴۰۵/۰۰۱۲»، داخلی «د ۱۴۰۵/۰۰۱۲»
export function formatIndicatorNo(kind, year, seq, unitCode = '') {
  const prefix = KIND_PREFIX[kind] || 'ن';
  const code = unitCode ? `${unitCode}/` : '';
  return `${prefix} ${code}${year}/${pad(seq, 4)}`;
}

export function splitTags(value) {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value || '').split(/[,،\n]/).map((v) => v.trim()).filter(Boolean);
}

export function parseJsonList(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function applyTemplateVars(text, vars = {}) {
  let out = String(text || '');
  for (const [key, value] of Object.entries(vars)) {
    out = out.split(`{{${key}}}`).join(String(value ?? ''));
  }
  return out;
}

export function letterStatusLabel(status) {
  return STATUS_LABEL[status] || status || '';
}
