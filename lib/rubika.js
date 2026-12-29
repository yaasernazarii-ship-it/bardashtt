// ارسال پیام به کانال روبیکا از طریق Bot API نسخهٔ ۳.
// ربات را از BotFather روبیکا می‌سازند و باید در کانال مقصد ادمین باشد.
const API_BASE = 'https://botapi.rubika.ir/v3';

export function rubikaConfig() {
  const token = (process.env.RUBIKA_BOT_TOKEN || '').trim();
  const chatId = (process.env.RUBIKA_CHAT_ID || '').trim();
  return { token, chatId, ok: Boolean(token && chatId) };
}

export async function sendRubikaMessage(text) {
  const { token, chatId, ok } = rubikaConfig();
  if (!ok) return { ok: false, error: 'RUBIKA not configured' };

  try {
    const res = await fetch(`${API_BASE}/${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    const data = await res.json().catch(() => ({}));
    // روبیکا در موفقیت status: "OK" و در خطا status: "ERROR" با error_code برمی‌گرداند.
    const success = String(data.status || '').toUpperCase() === 'OK';
    return { ok: success, status: res.status, raw: data };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}
