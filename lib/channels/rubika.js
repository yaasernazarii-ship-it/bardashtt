// ارسال پیام و عکس به کانال روبیکا از طریق Bot API نسخهٔ ۳.
// ربات را از BotFather روبیکا می‌سازند و باید در کانال مقصد ادمین باشد.
// برای عکس، ابتدا requestSendFile آدرس آپلود می‌دهد، فایل آپلود می‌شود و شناسهٔ
// برگشتی با sendFile همراه متن به کانال می‌رود.
const API_BASE = 'https://botapi.rubika.ir/v3';
const TIMEOUT = 30000;

async function request(url, body, headers = { 'Content-Type': 'application/json' }) {
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(TIMEOUT) });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } catch (error) {
    return { status: 0, data: { status: 'ERROR', error: String(error?.message || error) } };
  }
}

export function rubikaConfig() {
  const token = (process.env.RUBIKA_BOT_TOKEN || '').trim();
  const chatId = (process.env.RUBIKA_CHAT_ID || '').trim();
  return { token, chatId, ok: Boolean(token && chatId) };
}

// روبیکا در موفقیت status: "OK" و در خطا status: "ERROR" برمی‌گرداند.
function result(res) {
  const ok = String(res.data?.status || '').toUpperCase() === 'OK';
  return {
    ok,
    status: res.status,
    raw: res.data,
    error: ok ? undefined : res.data?.description || res.data?.error || `HTTP ${res.status}`,
  };
}

export async function sendRubikaMessage(text) {
  const { token, chatId, ok } = rubikaConfig();
  if (!ok) return { ok: false, error: 'RUBIKA not configured' };
  const res = await request(`${API_BASE}/${token}/sendMessage`, JSON.stringify({ chat_id: chatId, text }));
  return result(res);
}

// ارسال ویدئو با متن به کانال روبیکا. مثل عکس، اول نشانی آپلود گرفته
// می‌شود و شناسهٔ فایل با sendFile به کانال می‌رود؛ فقط نوع درخواست Video است.
export async function sendRubikaVideo(text, video) {
  const { token, chatId, ok } = rubikaConfig();
  if (!ok) return { ok: false, error: 'RUBIKA not configured' };

  const ticket = await request(`${API_BASE}/${token}/requestSendFile`, JSON.stringify({ type: 'Video' }));
  const uploadUrl = ticket.data?.data?.upload_url || ticket.data?.upload_url;
  if (!uploadUrl) {
    const fallback = await sendRubikaMessage(text);
    return { ...fallback, videoSkipped: true };
  }

  let fileId = null;
  try {
    const form = new FormData();
    form.append('file', new Blob([video.buffer], { type: video.contentType }), video.filename);
    const up = await fetch(uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
    const data = await up.json().catch(() => ({}));
    fileId = data?.data?.file_id || data?.file_id;
  } catch { /* پایین‌تر به ارسال متنی برمی‌گردیم */ }

  if (!fileId) {
    const fallback = await sendRubikaMessage(text);
    return { ...fallback, videoSkipped: true };
  }

  const res = await request(`${API_BASE}/${token}/sendFile`, JSON.stringify({ chat_id: chatId, file_id: fileId, text }));
  return result(res);
}

export async function sendRubikaPhoto(text, image) {
  const { token, chatId, ok } = rubikaConfig();
  if (!ok) return { ok: false, error: 'RUBIKA not configured' };

  // ۱) گرفتن نشانی آپلود
  const ticket = await request(`${API_BASE}/${token}/requestSendFile`, JSON.stringify({ type: 'Image' }));
  const uploadUrl = ticket.data?.data?.upload_url || ticket.data?.upload_url;
  if (!uploadUrl) {
    const fallback = await sendRubikaMessage(text);
    return { ...fallback, photoSkipped: true };
  }

  // ۲) آپلود فایل و گرفتن شناسه
  let fileId = null;
  try {
    const form = new FormData();
    form.append('file', new Blob([image.buffer], { type: image.contentType }), image.filename);
    const up = await fetch(uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(TIMEOUT) });
    const data = await up.json().catch(() => ({}));
    fileId = data?.data?.file_id || data?.file_id;
  } catch { /* پایین‌تر به ارسال متنی برمی‌گردیم */ }

  if (!fileId) {
    const fallback = await sendRubikaMessage(text);
    return { ...fallback, photoSkipped: true };
  }

  // ۳) ارسال عکس با متن
  const res = await request(`${API_BASE}/${token}/sendFile`, JSON.stringify({ chat_id: chatId, file_id: fileId, text }));
  const out = result(res);
  if (!out.ok) {
    const fallback = await sendRubikaMessage(text);
    return { ...fallback, photoSkipped: true };
  }
  return out;
}
