// پر کردن جای‌نگهدارهای متن پیامک — بدون هیچ وابستگی سمت سرور، تا هم مسیرهای API
// (lib/purchaseSms.js، lib/smsAdmin.js) و هم پیش‌نمایش پنل (components/AdminSms.js)
// دقیقاً یک متن بسازند.

const money = (n) => Number(n || 0).toLocaleString('fa-IR');

/**
 * @param {string} template متن با جای‌نگهدارهایی مثل {نام}
 * @param {Record<string, string|number|null|undefined>} tokens مقدارِ هر جای‌نگهدار (کلید = خودِ توکن)
 */
export function fillSmsTemplate(template, tokens = {}) {
  let out = String(template || '');
  for (const [token, value] of Object.entries(tokens)) {
    out = out.split(token).join(String(value ?? ''));
  }
  // اگر مقدارِ یک جای‌نگهدار خالی بود، خطِ «برچسب:» بی‌مقدار نباید در پیامک بماند.
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => line && !/^[^:：]{1,30}[:：]$/.test(line))
    .join('\n');
}

// متنِ پیامکِ «فاکتور پرداخت‌نشده» (لینک پرداخت). جای‌نگهدار {کدپیگیری} در این متن
// همان لینک پرداخت است — همان قراردادی که در lib/purchaseSms.js بوده است.
export function paymentLinkSmsText(template, { name, title, amount, link } = {}) {
  return fillSmsTemplate(template, {
    '{نام}': String(name || '').trim(),
    '{عنوان}': String(title || '').trim(),
    '{مبلغ}': money(amount),
    '{کدپیگیری}': String(link || ''),
  });
}
