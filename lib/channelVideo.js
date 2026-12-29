import { sendVideoToChannel as sendBaleVideo, channelId as baleChannelId } from '@/lib/bale';
import { eitaaConfig, sendEitaaVideo } from '@/lib/channels/eitaa';
import { rubikaConfig, sendRubikaVideo } from '@/lib/channels/rubika';

// انتشار ویدئوی آموزشی در کانال‌های پیام‌رسان.
// کپشن فقط اینجا مصرف می‌شود و هیچ مسیر عمومی آن را برنمی‌گرداند.
// هر کانال مستقل است: نبودِ توکنِ یک پیام‌رسان یا خطای آن، بقیه را متوقف نمی‌کند.

const CAPTION_LIMIT = 1000; // سقف محافظه‌کارانه؛ ایتا و روبیکا کپشن کوتاه‌تری می‌پذیرند

export const VIDEO_CHANNELS = [
  {
    key: 'bale',
    label: 'بله',
    field: 'baleSentAt',
    enabled: () => Boolean(process.env.BALE_BOT_TOKEN && baleChannelId()),
    send: (video, caption) => sendBaleVideo(video.buffer, video.filename, caption, video.contentType),
  },
  {
    key: 'eitaa',
    label: 'ایتا',
    field: 'eitaaSentAt',
    enabled: () => eitaaConfig().ok,
    send: (video, caption) => sendEitaaVideo(caption, video),
  },
  {
    key: 'rubika',
    label: 'روبیکا',
    field: 'rubikaSentAt',
    enabled: () => rubikaConfig().ok,
    send: (video, caption) => sendRubikaVideo(caption, video),
  },
];

export function activeVideoChannels() {
  return VIDEO_CHANNELS.filter((c) => c.enabled()).map((c) => ({ key: c.key, label: c.label }));
}

export function clipCaption(text) {
  const clean = String(text || '').trim();
  return clean.length > CAPTION_LIMIT ? `${clean.slice(0, CAPTION_LIMIT - 1)}…` : clean;
}

// نتیجه: { results: [{ key, label, ok, skipped, error }], sentFields: { baleSentAt: Date, ... }, errors: {...} }
export async function publishVideoToChannels(video, caption) {
  const text = clipCaption(caption);
  const results = [];
  const sentFields = {};
  const errors = {};

  for (const channel of VIDEO_CHANNELS) {
    if (!channel.enabled()) {
      results.push({ key: channel.key, label: channel.label, ok: false, skipped: true, error: 'پیکربندی نشده' });
      continue;
    }
    let out;
    try {
      out = await channel.send(video, text);
    } catch (error) {
      out = { ok: false, error: String(error?.message || error) };
    }
    const ok = !!out?.ok;
    results.push({ key: channel.key, label: channel.label, ok, error: ok ? null : String(out?.error || 'ارسال انجام نشد').slice(0, 200) });
    if (ok) sentFields[channel.field] = new Date();
    else errors[channel.key] = String(out?.error || 'ارسال انجام نشد').slice(0, 300);
  }

  return { results, sentFields, errors };
}
