// ارسال پیام و فایل به پیام‌رسان «بله» از طریق Bot API (سازگار با ساختار تلگرام).
// توکن و شناسه‌ی چت از متغیرهای محیطی خوانده می‌شوند.
const API_BASE = 'https://tapi.bale.ai';

function config() {
  const token = process.env.BALE_BOT_TOKEN;
  const chatId = process.env.BALE_CHAT_ID;
  return { token, chatId, ok: Boolean(token && chatId) };
}

export function isBaleConfigured() {
  return config().ok;
}

// ارسال یک پیام متنی.
export async function sendMessage(text) {
  const { token, chatId, ok } = config();
  if (!ok) return { ok: false, error: 'BALE not configured' };
  const res = await fetch(`${API_BASE}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  return res.json().catch(() => ({ ok: false }));
}

// ارسال یک فایل به همراه کپشن.
export async function sendDocument(buffer, filename, caption, contentType = 'application/pdf') {
  const { token, chatId, ok } = config();
  if (!ok) return { ok: false, error: 'BALE not configured' };
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) form.append('caption', caption);
  form.append('document', new Blob([buffer], { type: contentType }), filename);
  const res = await fetch(`${API_BASE}/bot${token}/sendDocument`, { method: 'POST', body: form });
  return res.json().catch(() => ({ ok: false }));
}

// کانال عمومی سایت. جدا از BALE_CHAT_ID (چت خصوصیِ گزارش‌های داخلی) نگه داشته می‌شود
// تا اطلاعات شخصی متقاضیان هرگز در کانال منتشر نشود.
export function channelId() {
  return (process.env.BALE_CHANNEL_ID || '@bardasht_family').trim();
}

// ارسال پیام به کانال عمومی. فقط برای اطلاعیه‌های عمومی مثل خبر تازه.
export async function sendToChannel(text) {
  const token = process.env.BALE_BOT_TOKEN;
  const chatId = channelId();
  if (!token || !chatId) return { ok: false, error: 'BALE channel not configured' };
  const res = await fetch(`${API_BASE}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: false }),
  });
  return res.json().catch(() => ({ ok: false }));
}

// ارسال عکس با متن به کانال: خبر همان‌طور که در سایت دیده می‌شود، با کاور.
// فایل به‌صورت multipart آپلود می‌شود تا به درسترس‌بودن نشانی از سمت بله وابسته نباشد.
// ارسال ویدئو با متن به کانال. متن همان کپشن است و همراه خودِ فایل می‌رود تا
// در کانال زیر ویدئو دیده شود. فایل با multipart آپلود می‌شود، نه با نشانی،
// چون نشانی محلی سرور از بیرون برای بله قابل دریافت نیست.
export async function sendVideoToChannel(buffer, filename, caption, contentType = 'video/mp4') {
  const token = process.env.BALE_BOT_TOKEN;
  const chatId = channelId();
  if (!token || !chatId) return { ok: false, error: 'BALE channel not configured' };
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) form.append('caption', caption);
  form.append('supports_streaming', 'true');
  form.append('video', new Blob([buffer], { type: contentType }), filename);
  const res = await fetch(`${API_BASE}/bot${token}/sendVideo`, { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
  const data = await res.json().catch(() => ({ ok: false }));
  return { ok: !!data.ok, raw: data, error: data.ok ? undefined : (data.description || `HTTP ${res.status}`) };
}

export async function sendPhotoToChannel(buffer, filename, caption, contentType = 'image/jpeg') {
  const token = process.env.BALE_BOT_TOKEN;
  const chatId = channelId();
  if (!token || !chatId) return { ok: false, error: 'BALE channel not configured' };
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) form.append('caption', caption);
  form.append('photo', new Blob([buffer], { type: contentType }), filename);
  const res = await fetch(`${API_BASE}/bot${token}/sendPhoto`, { method: 'POST', body: form });
  return res.json().catch(() => ({ ok: false }));
}
