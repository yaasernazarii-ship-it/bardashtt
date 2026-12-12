// ارسال پیام و عکس به کانال ایتا از طریق API ایتایار.
// دو مسیر متفاوت وجود دارد و شکل توکن همیشه قابل‌اعتماد نیست (توکن پنلِ ربات هم
// دونقطه دارد)، پس ابتدا مسیر پنل امتحان می‌شود و اگر «token invalid» برگشت،
// مسیر برنامه امتحان می‌شود:
//  - مسیر پنل:   `POST /api/{token}/{method}` با body json
//  - مسیر برنامه: `POST /api/app/{method}` با token در body و آپلود multipart
// تایپ فایل در مسیر پنل با پسوند نام فایل تعیین می‌شود.
const BASE = 'https://eitaayar.ir/api';
const TIMEOUT = 30000;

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

// توکن معتبر نیست => مسیر دیگر را امتحان کن (نه خطای واقعی ارسال).
function invalidToken(res) {
  return /token invalid/i.test(String(res.data?.description || ''));
}

async function viaPanel(token, body) {
  return result(await post(`${BASE}/${token}/sendMessage`, JSON.stringify(body)));
}

async function viaApp(method, fields, file) {
  const form = new FormData();
  form.append('token', fields.token);
  for (const [key, value] of Object.entries(fields)) {
    if (key !== 'token') form.append(key, String(value));
  }
  if (file) form.append('file', new Blob([file.buffer], { type: file.contentType }), file.filename);
  const res = await post(`${BASE}/app/${method}`, form, {});
  return result(res);
}

export async function sendEitaaMessage(text) {
  const { token, chatId, ok } = eitaaConfig();
  if (!ok) return { ok: false, error: 'EITAA not configured' };

  const panel = await viaPanel(token, { chat_id: chatId, text });
  if (panel.ok || !invalidToken(panel)) return panel;
  return viaApp('sendMessage', { token, chat_id: chatId, text });
}

// ارسال ویدئو با متن به کانال ایتا. همان مسیر sendFile که برای عکس استفاده
// می‌شود؛ ایتا نوع رسانه را از پسوند فایل تشخیص می‌دهد و متن را caption می‌گذارد.
export async function sendEitaaVideo(text, video) {
  const { token, chatId, ok } = eitaaConfig();
  if (!ok) return { ok: false, error: 'EITAA not configured' };

  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (text) form.append('caption', text);
  form.append('file', new Blob([video.buffer], { type: video.contentType }), video.filename);
  const panel = result(await post(`${BASE}/${token}/sendFile`, form, {}));

  let out = panel;
  if (!panel.ok && invalidToken(panel)) {
    out = await viaApp('sendVideo', { token, chat_id: chatId, caption: text }, video);
  }

  // اگر ارسال ویدئو ممکن نبود، متن می‌رود تا پیام از دست نرود.
  if (!out.ok) {
    const fallback = await sendEitaaMessage(text);
    return { ...fallback, videoSkipped: true, videoError: out.error };
  }
  return out;
}

export async function sendEitaaPhoto(text, image) {
  const { token, chatId, ok } = eitaaConfig();
  if (!ok) return { ok: false, error: 'EITAA not configured' };

  // مسیر پنل: فایل با multipart و متن در caption؛ نوع رسانه از پسوند فایل.
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (text) form.append('caption', text);
  form.append('file', new Blob([image.buffer], { type: image.contentType }), image.filename);
  const panel = result(await post(`${BASE}/${token}/sendFile`, form, {}));

  let out = panel;
  if (!panel.ok && invalidToken(panel)) {
    out = await viaApp('sendPhoto', { token, chat_id: chatId, caption: text }, image);
  }

  // اگر ارسال عکس در دسترس نبود، متن می‌رود تا خبر از دست نرود.
  if (!out.ok) {
    const fallback = await sendEitaaMessage(text);
    return { ...fallback, photoSkipped: true, photoError: out.error };
  }
  return out;
}
