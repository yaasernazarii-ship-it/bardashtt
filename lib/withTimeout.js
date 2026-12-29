// اجرای یک کوئری با مهلت زمانی.
//
// چرا به‌جای Promise.race ساده؟ در Promise.race اگر کوئری بعد از برنده‌شدن مهلت
// رد شود، آن rejection کسی را ندارد و در Node می‌تواند به «unhandled rejection»
// تبدیل شود — یعنی دقیقاً در لحظه‌ای که دیتابیس قطع است، سرور هم به خاطر آن بیفتد.
// اینجا نتیجهٔ دیررس یا خطای دیررس بی‌صدا نادیده گرفته می‌شود و همیشه یک مقدار
// مشخص (fallback) برمی‌گردد.
export function withTimeout(queryOrFn, ms, fallback) {
  let pending;
  try {
    pending = typeof queryOrFn === 'function' ? queryOrFn() : queryOrFn;
  } catch {
    return Promise.resolve(fallback);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), ms);

    Promise.resolve(pending).then(
      (value) => finish(value === undefined ? fallback : value),
      () => finish(fallback),
    );
  });
}
