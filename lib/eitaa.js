// ارسال پیام به کانال ایتا از طریق API رسمی برنامه‌ها.
// توکن و شناسهٔ کانال از متغیرهای محیطی خوانده می‌شوند؛ اگر هرکدام خالی باشد
// این کانال در فهرست کانال‌های فعال قرار نمی‌گیرد و انتشار خبر برایش تلاش نمی‌شود.
const APP_URL = 'https://eitaayar.ir/api/app/sendMessage';

export function eitaaConfig() {
  const token = (process.env.EITAA_BOT_TOKEN || '').trim();
  const chatId = (process.env.EITAA_CHAT_ID || '').trim();
  return { token, chatId, ok: Boolean(token && chatId) };
}

export async function sendEitaaMessage(text) {
  const { token, chatId, ok } = eitaaConfig();
  if (!ok) return { ok: false, error: 'EITAA not configured' };

  try {
    const res = await fetch(APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chat_id: chatId, text }),
    });
    const data = await res.json().catch(() => ({}));
    // پاسخ موفق ایتایار ok:true دارد؛ بعضی نسخه‌ها فقط status برمی‌گردانند.
    const success = data.ok === true || data.status === 'OK' || res.ok === true && data.ok !== false;
    return { ok: Boolean(success), status: res.status, raw: data };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}
