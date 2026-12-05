// ارسال پیام و عکس به کانال ایتا از طریق API ایتایار.
// دو حالت پشتیبانی می‌شود و از شکل توکن تشخیص داده می‌شود:
//  - توکن برنامه (شامل «:») → مسیر /api/app/...
//  - توکن پنل (بدون «:») → مسیر /api/{token}/...
// در حالت پنل، ارسال فایل باید multipart باشد و متن در فیلد caption می‌رود.
const BASE = 'https://eitaayar.ir/api';
const TIMEOUT = 25000;

function post(url, body, headers = { 'Content-Type': 'application/json' }) {
  return fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(TIMEOUT),
  }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }).catch((error) => ({ status: 0, data: { ok: false, error: String(error?.message || error) } }));
}

export function eitaaConfig() {
  const token = (process.env.EITAA_BOT_TOKEN || '').trim();
  const chatId = (process.env.EITAA_CHAT_ID || '').trim();
  return { token, chatId, ok: Boolean(token && chatId) };
}

function result(res) {
  const ok = res.data?.ok === true || String(res.data?.status || '').toUpperCase() === 'OK';
  return {
    ok,
    status: res.status,
    raw: res.data,
    error: ok ? undefined : res.data?.description || res.data?.error || `HTTP ${res.status}`,
  };
}

export async function sendEitaaMessage(text) {
  const { token, chatId, ok } = eitaaConfig();
  if (!ok) return { ok: false, error: 'EITAA not configured' };
  const url = token.includes(':') ? `${BASE}/app/sendMessage` : `${BASE}/${token}/sendMessage`;
  const body = { token, chat_id: chatId, text };
  return result(await post(url, JSON.stringify(body)));
}

export async function sendEitaaPhoto(text, image) {
  const { token, chatId, ok } = eitaaConfig();
  if (!ok) return { ok: false, error: 'EITAA not configured' };

  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (text) form.append('caption', text);
  form.append('file', new Blob([image.buffer], { type: image.contentType }), image.filename);

  const url = token.includes(':') ? `${BASE}/app/sendPhoto` : `${BASE}/${token}/sendFile`;
  if (token.includes(':')) form.append('token', token);

  const res = await post(url, form, {});
  const out = result(res);
  // اگر ارسال عکس در این حالت پشتیبانی نشد، متن با همان ساختار قبلی ارسال می‌شود
  // تا خبر از دست نرود و فقط تصویر کمتر شود.
  if (!out.ok) {
    const fallback = await sendEitaaMessage(text);
    return { ...fallback, photoSkipped: true };
  }
  return out;
}
