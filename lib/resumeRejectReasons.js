// دلیل‌های استاندارد رد عکس و اتود در بررسی رزومه.
// یک منبع مشترک برای پنل، API، صفحهٔ هنرجو و متن پیامک؛ تا متن انتخاب‌شده در
// پنل با آنچه هنرجو می‌بیند همیشه یکی باشد.

export const PHOTO_REJECT_REASONS = [
  { value: 'frame', label: 'قاب تصویر Medium Close-Up نیست' },
  { value: 'hijab', label: 'حجاب یا پوشش رعایت نشده' },
  { value: 'background', label: 'پس‌زمینه نامناسب' },
  { value: 'quality', label: 'کیفیت یا نور پایین' },
  { value: 'pose', label: 'زاویهٔ صورت درست نیست' },
  { value: 'duplicate', label: 'عکس تکراری است' },
  { value: 'inappropriate', label: 'عکس نامناسب' },
  { value: 'other', label: 'سایر' },
];

export const PORTFOLIO_REJECT_REASONS = [
  { value: 'quality', label: 'کیفیت تصویر پایین است' },
  { value: 'audio', label: 'صدا واضح نیست' },
  { value: 'ownership', label: 'اتود کار خودِ متقاضی نیست' },
  { value: 'relevance', label: 'متناسب با رزومه نیست' },
  { value: 'length', label: 'مدت یا حجم نامناسب' },
  { value: 'other', label: 'سایر' },
];

const PHOTO_MAP = new Map(PHOTO_REJECT_REASONS.map((r) => [r.value, r.label]));
const PORTFOLIO_MAP = new Map(PORTFOLIO_REJECT_REASONS.map((r) => [r.value, r.label]));

/** برچسب فارسی یک کد دلیل؛ اگر کد ناشناس بود، کد خام برمی‌گردد. */
export function photoReasonLabel(value) {
  return PHOTO_MAP.get(String(value || '')) || String(value || '');
}

export function portfolioReasonLabel(value) {
  return PORTFOLIO_MAP.get(String(value || '')) || String(value || '');
}

/** اعتبارسنجی کد دلیل؛ null یعنی نامعتبر. */
export function isValidPhotoReason(value) {
  return PHOTO_MAP.has(String(value || ''));
}

export function isValidPortfolioReason(value) {
  return PORTFOLIO_MAP.has(String(value || ''));
}
