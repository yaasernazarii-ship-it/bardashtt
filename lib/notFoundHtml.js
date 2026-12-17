// صفحهٔ ۴۰۴ برای Route Handlerها (مثل مسیر لینک کوتاه که هر آدرس تک‌بخشی
// ناموجود را می‌گیرد). Next در Route Handler صفحهٔ app/not-found.js را رندر
// نمی‌کند و فقط بدنهٔ خالی با کد ۴۰۴ می‌دهد؛ اینجا همان صفحهٔ فارسی به‌صورت
// HTML برگردانده می‌شود تا بازدیدکننده به بن‌بست نخورد.
export function notFoundHtml() {
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>صفحه پیدا نشد | خانواده برداشت</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#F7FBFB;color:#1B1B1B;font-family:Tahoma,system-ui,sans-serif;
       min-height:100svh;display:flex;align-items:center;justify-content:center;padding:32px 20px}
  .w{max-width:520px;text-align:center}
  .n{font-size:clamp(3.5rem,12vw,6rem);font-weight:900;line-height:1;color:#1B1B1B}
  h1{font-size:1.35rem;font-weight:800;margin:18px 0 10px}
  p{color:#6F6F6F;font-size:.95rem;line-height:2;margin:0 0 24px}
  .b{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
  a{text-decoration:none;padding:12px 26px;border-radius:100px;font-weight:700;font-size:.9rem}
  .p{background:#1B1B1B;color:#fff}
  .s{background:#fff;color:#1B1B1B;border:1.5px solid #E7E7E7}
</style>
</head>
<body>
  <div class="w">
    <div class="n">۴۰۴</div>
    <h1>این صفحه پیدا نشد</h1>
    <p>ممکن است نشانی تغییر کرده باشد یا لینک اشتباه تایپ شده باشد.</p>
    <div class="b">
      <a class="p" href="/">بازگشت به صفحهٔ اصلی</a>
      <a class="s" href="/courses">دیدن دوره‌ها</a>
    </div>
  </div>
</body>
</html>`;
}
