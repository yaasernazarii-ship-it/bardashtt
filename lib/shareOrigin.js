// ریشهٔ لینک کپی‌شده: همیشه نسخهٔ www.
// لینک فرم بیشتر داخل مرورگر داخلی پیام‌رسان‌ها (اینستاگرام، بله) باز می‌شود و
// پرش ۳۰۱ بین دامنهٔ بدون www و www در WebView اندروید گاهی به صفحهٔ خطای
// بارگذاری می‌رسد؛ با ثابت نگه‌داشتن نسخهٔ www این پرش از اول وجود ندارد.
export function shareOrigin() {
  if (typeof window === 'undefined') return '';
  return window.location.origin.replace('://bardashtt.com', '://www.bardashtt.com');
}
