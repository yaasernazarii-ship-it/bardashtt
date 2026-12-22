import { createHash } from 'crypto';
import { prisma } from './prisma';
import { getSessionUser, isManager } from './auth';

// شمارندهٔ بازدید صفحهٔ عمومی فرم.
// هدف: پاسخ به «چند نفر فرم را دیدند» بدون آلوده‌شدن به ربات‌ها، پیش‌بارگذاری لینک
// و بازدیدِ خودِ مدیر از پنل. IP خام ذخیره نمی‌شود؛ فقط هش آن برای شمردن یکتاها.

// ربات‌ها و پیش‌نمایش‌های لینک (تلگرام، واتساپ، بله، ایتا، اینستاگرام و ...).
const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link preview|whatsapp|telegram|python-|curl\/|wget\/|headless|phantomjs|lighthouse|pingdom|uptime|monitor/i;

const SALT = process.env.FORM_VIEW_SALT || 'bardasht-form-view-v1';

function clientIp(headers) {
  const forwarded = headers.get('x-forwarded-for') || headers.get('x-real-ip') || '';
  return String(forwarded).split(',')[0].trim().slice(0, 64) || 'unknown';
}

// منبع بازدید از ارجاع‌دهنده: برای اینکه معلوم شود لینک از کدام پیام‌رسان آمده.
export function viewSource(referer) {
  const r = String(referer || '').toLowerCase();
  if (!r) return 'direct';
  if (/ble\.ir|bale\.ai|tapi\.bale/.test(r)) return 'bale';
  if (/eitaa\.com|eitaayar/.test(r)) return 'eitaa';
  if (/rubika\.ir/.test(r)) return 'rubika';
  if (/instagram\.com|l\.instagram/.test(r)) return 'instagram';
  if (/bardashtt\.com|bardashtt\.ir/.test(r)) return 'site';
  return 'other';
}

/**
 * ثبت یک بازدید. هرگز خطا را به بالادست پرتاب نمی‌کند؛ نمایش فرم نباید به
 * خاطر شمارنده شکست بخورد.
 * @returns {Promise<boolean>} آیا این بازدید شمرده شد.
 */
export async function recordFormView(formId, headers) {
  try {
    // پیش‌بارگذاری Next (prefetch) بازدید واقعی نیست.
    if (headers.get('next-router-prefetch') || headers.get('purpose') === 'prefetch' || headers.get('x-purpose') === 'prefetch') {
      return false;
    }
    // بازدید خود مدیر/ادیتور از فرم، آمار را متورم می‌کند.
    const user = await getSessionUser();
    if (user && isManager(user)) return false;

    const ua = String(headers.get('user-agent') || '');
    if (!ua || BOT_UA.test(ua)) return false;

    const ip = clientIp(headers);
    const visitorHash = createHash('sha256').update(`${SALT}|${ip}|${ua}`).digest('hex').slice(0, 32);

    await prisma.formView.create({
      data: { formId, visitorHash, source: viewSource(headers.get('referer')) },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * آمار بازدید یک یا چند فرم: بازدید کل، بازدیدکنندهٔ یکتا و تعداد بازدید امروز.
 * @returns {Promise<Map<string, {views:number, visitors:number, today:number}>>}
 */
export async function formViewStats(formIds) {
  const ids = [...new Set((formIds || []).filter(Boolean))];
  const empty = new Map(ids.map((id) => [id, { views: 0, visitors: 0, today: 0 }]));
  if (ids.length === 0) return empty;

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const rows = await prisma.$queryRaw`
      SELECT "formId",
             COUNT(*)::int AS views,
             COUNT(DISTINCT "visitorHash")::int AS visitors,
             COUNT(*) FILTER (WHERE "createdAt" >= ${startOfToday})::int AS today
      FROM "FormView"
      WHERE "formId" = ANY(${ids})
      GROUP BY "formId"
    `;
    for (const row of rows) {
      empty.set(row.formId, { views: row.views, visitors: row.visitors, today: row.today });
    }
    return empty;
  } catch {
    return empty;
  }
}

// روند روزانهٔ یک فرم برای نمایش نمودار ساده در صفحهٔ پاسخ‌ها.
export async function formViewDaily(formId, days = 14) {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - (days - 1));

  try {
    const rows = await prisma.$queryRaw`
      SELECT DATE_TRUNC('day', "createdAt")::date AS day,
             COUNT(*)::int AS views,
             COUNT(DISTINCT "visitorHash")::int AS visitors
      FROM "FormView"
      WHERE "formId" = ${formId} AND "createdAt" >= ${from}
      GROUP BY 1
      ORDER BY 1
    `;
    const byDay = new Map(rows.map((r) => [new Date(r.day).toISOString().slice(0, 10), r]));
    const out = [];
    for (let i = 0; i < days; i += 1) {
      const d = new Date(from);
      d.setDate(from.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const row = byDay.get(key);
      out.push({ day: key, views: row?.views || 0, visitors: row?.visitors || 0 });
    }
    return out;
  } catch {
    return [];
  }
}
