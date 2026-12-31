// ثابت‌ها و برچسب‌های مشترک «تقویم تولید محتوای شبکه‌های اجتماعی».
// این فایل عمداً به prisma وابسته نیست تا هم APIs و هم کامپوننت‌های کلاینت
// بتوانند از برچسب‌ها و رنگ‌های پلتفرم استفاده کنند.

export const PLATFORMS = [
  { key: 'instagram', label: 'اینستاگرام', short: 'اینستا', color: '#C13584' },
  { key: 'telegram', label: 'تلگرام', short: 'تلگرام', color: '#229ED9' },
  { key: 'aparat', label: 'آپارات', short: 'آپارات', color: '#ED145B' },
  { key: 'youtube', label: 'یوتیوب', short: 'یوتیوب', color: '#E11D48' },
  { key: 'website', label: 'وب‌سایت و وبلاگ', short: 'سایت', color: '#1F2937' },
];
export const PLATFORM_LABEL = Object.fromEntries(PLATFORMS.map((p) => [p.key, p.label]));
export const PLATFORM_COLOR = Object.fromEntries(PLATFORMS.map((p) => [p.key, p.color]));

export const ITEM_FORMATS = [
  { key: 'post', label: 'پست', platforms: ['instagram', 'telegram'] },
  { key: 'carousel', label: 'کاروسل', platforms: ['instagram'] },
  { key: 'reel', label: 'ریلز', platforms: ['instagram'] },
  { key: 'story', label: 'استوری', platforms: ['instagram'] },
  { key: 'live', label: 'لایو', platforms: ['instagram', 'youtube'] },
  { key: 'video', label: 'ویدئو', platforms: ['aparat', 'youtube', 'telegram'] },
  { key: 'article', label: 'مقاله', platforms: ['website'] },
];
export const FORMAT_LABEL = Object.fromEntries(ITEM_FORMATS.map((f) => [f.key, f.label]));

export const PILLARS = [
  { key: 'education', label: 'آموزشی' },
  { key: 'behind_the_scenes', label: 'پشت صحنه' },
  { key: 'student_success', label: 'معرفی هنرجو و موفقیت‌ها' },
  { key: 'course_promo', label: 'معرفی دوره و ثبت‌نام' },
  { key: 'event', label: 'رویداد و اطلاع‌رسانی' },
  { key: 'motivation', label: 'انگیزشی' },
  { key: 'engagement', label: 'تعاملی و نظرسنجی' },
  { key: 'brand', label: 'برندینگ' },
];
export const PILLAR_LABEL = Object.fromEntries(PILLARS.map((p) => [p.key, p.label]));

export const ITEM_STATUSES = [
  { key: 'idea', label: 'ایده', tone: 'dark' },
  { key: 'planned', label: 'برنامه‌ریزی‌شده', tone: 'gold' },
  { key: 'producing', label: 'در حال تولید', tone: 'wine' },
  { key: 'ready', label: 'آماده انتشار', tone: 'green' },
  { key: 'published', label: 'منتشر شد', tone: 'green' },
  { key: 'cancelled', label: 'لغو شد', tone: 'wine' },
];
export const ITEM_STATUS_LABEL = Object.fromEntries(ITEM_STATUSES.map((s) => [s.key, s.label]));
export const ITEM_STATUS_TONE = Object.fromEntries(ITEM_STATUSES.map((s) => [s.key, s.tone]));

export const GOAL_CATEGORIES = [
  { key: 'growth', label: 'رشد و جذب مخاطب' },
  { key: 'content', label: 'تولید و کیفیت محتوا' },
  { key: 'engagement', label: 'تعامل و جامعه‌سازی' },
  { key: 'sales', label: 'فروش و ثبت‌نام' },
  { key: 'branding', label: 'برندینگ' },
];
export const GOAL_CATEGORY_LABEL = Object.fromEntries(GOAL_CATEGORIES.map((c) => [c.key, c.label]));

export const GOAL_PERIODS = [
  { key: 'yearly', label: 'سالانه' },
  { key: 'quarterly', label: 'فصلی' },
  { key: 'monthly', label: 'ماهانه' },
  { key: 'ongoing', label: 'مستمر' },
];
export const GOAL_PERIOD_LABEL = Object.fromEntries(GOAL_PERIODS.map((p) => [p.key, p.label]));

export const GOAL_PRIORITIES = [
  { key: 'high', label: 'بالا', tone: 'danger' },
  { key: 'medium', label: 'متوسط', tone: 'gold' },
  { key: 'low', label: 'پایین', tone: 'green' },
];
export const GOAL_PRIORITY_LABEL = Object.fromEntries(GOAL_PRIORITIES.map((p) => [p.key, p.label]));
export const GOAL_PRIORITY_TONE = Object.fromEntries(GOAL_PRIORITIES.map((p) => [p.key, p.tone]));

// ── مأموریت‌ها و یادداشت‌ها: تعیین مأموریت برای کارمند و ثبت یادداشت‌های کنار کار ──
export const MISSION_KINDS = [
  { key: 'mission', label: 'مأموریت کارمند' },
  { key: 'note', label: 'یادداشت' },
];
export const MISSION_KIND_LABEL = Object.fromEntries(MISSION_KINDS.map((k) => [k.key, k.label]));

export const MISSION_STATUSES = [
  { key: 'open', label: 'در انتظار شروع', tone: 'dark' },
  { key: 'in_progress', label: 'در حال انجام', tone: 'gold' },
  { key: 'done', label: 'انجام شد', tone: 'green' },
  { key: 'cancelled', label: 'لغو شد', tone: 'wine' },
];
export const MISSION_STATUS_LABEL = Object.fromEntries(MISSION_STATUSES.map((s) => [s.key, s.label]));
export const MISSION_STATUS_TONE = Object.fromEntries(MISSION_STATUSES.map((s) => [s.key, s.tone]));

export const MISSION_PRIORITIES = [
  { key: 'high', label: 'بالا', tone: 'danger' },
  { key: 'medium', label: 'متوسط', tone: 'gold' },
  { key: 'low', label: 'پایین', tone: 'green' },
];
export const MISSION_PRIORITY_LABEL = Object.fromEntries(MISSION_PRIORITIES.map((p) => [p.key, p.label]));
export const MISSION_PRIORITY_TONE = Object.fromEntries(MISSION_PRIORITIES.map((p) => [p.key, p.tone]));
