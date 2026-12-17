import { createHash } from 'crypto';
import { prisma } from './prisma';

// شمارندهٔ بازدید کل سایت.
// هر بازدید در ردیف «روز × مسیر × بازدیدکننده» ثبت می‌شود و دفعات بعد همان ردیف
// فقط شمارنده‌اش بالا می‌رود؛ این‌طور حجم جدول با هر کلیک رشد نمی‌کند.
// ربات‌ها، پیش‌نمایش لینک پیام‌رسان‌ها، پیش‌بارگذاری Next و بازدید مدیر/ادیتور شمرده نمی‌شود.

const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link preview|whatsapp|telegram|python-|curl\/|wget\/|headless|phantomjs|lighthouse|pingdom|uptime|monitor|ahrefs|semrush|mj12|dotbot|petalbot|yandex/i;

// مسیرهایی که بازدید «صفحه» نیستند.
const SKIP_PREFIX = ['/api/', '/_next/', '/media/', '/uploads/', '/favicon', '/manifest', '/robots.txt', '/sitemap'];

// درخواست‌های اسکنرِ آسیب‌پذیری (جست‌وجوی فایل محیطی، بکاپ، وردپرس و ...) بازدید
// واقعی نیستند. مسیرهای واقعی سایت پسوند فایل ندارند، پس این فیلتر بدون ضرر است.
const SCANNER_PATH = /(^\/\.)|(^\/wp-)|(^\/xmlrpc)|(^\/dump\/)|(^\/prod\/)|(^\/shop\/)|(^\/static\/)|(^\/cgi-bin)|(^\/admin\/)|(^\/test\/)|(^\/tests\/)|(^\/server\.)|\.(env|json|html?|php|xml|bak|sql|zip|gz|tar|old|log|ini|ya?ml|conf)$/i;

function isScannerPath(p) {
  let decoded = p;
  for (let i = 0; i < 2; i += 1) {
    try { decoded = decodeURIComponent(decoded); } catch { break; }
  }
  // صفحه‌های واقعی سایت نقطه در مسیر ندارند؛ اسکنرها همیشه دنبال فایل دخیره‌سازی یا .env‌اند.
  if (decoded.includes('.') || /%2e/i.test(decoded)) return true;
  if (SCANNER_PATH.test(decoded)) return true;
  return /(^|\/)(env|config|secret|backup|sql|setup|shell|database|plugin|plugins|server|dump|thumb|releases)(\/|$)/i.test(decoded);
}

const SALT = process.env.SITE_VISIT_SALT || process.env.FORM_VIEW_SALT || 'bardasht-site-visit-v1';

const TEHRAN_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** تاریخ امروز به وقت تهران، به شکل YYYY-MM-DD. */
export function tehranDay(date = new Date()) {
  return TEHRAN_DAY.format(date);
}

// مسیرهای پویا برای گزارش «پربازدیدترین صفحات» خلاصه می‌شوند تا هر خبر
// یک ردیف جدا نشود؛ مسیرهای ثابت خودشان می‌مانند.
const DYNAMIC_PREFIXES = [
  '/news/', '/blog/', '/works/', '/courses/', '/online-learning/', '/actors/',
  '/social-responsibility/', '/community/u/', '/gallery/', '/f/',
];

export function normalizeVisitPath(pathname) {
  let p = String(pathname || '/').split('?')[0].split('#')[0];
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  if (!p.startsWith('/')) p = `/${p}`;
  for (const prefix of DYNAMIC_PREFIXES) {
    if (p.startsWith(prefix) && p.length > prefix.length) return `${prefix}*`;
  }
  return p.slice(0, 160);
}

function detectDevice(ua) {
  const s = String(ua || '');
  if (/iPad|Tablet|PlayBook|Silk/i.test(s)) return 'tablet';
  if (/Mobi|Android|iPhone|iPod|Windows Phone/i.test(s)) return 'mobile';
  return 'desktop';
}

export function visitSource(referer) {
  const r = String(referer || '').toLowerCase();
  if (!r) return 'direct';
  if (/ble\.ir|bale\.ai/.test(r)) return 'bale';
  if (/eitaa\.com|eitaayar/.test(r)) return 'eitaa';
  if (/rubika\.ir/.test(r)) return 'rubika';
  if (/instagram\.com|l\.instagram/.test(r)) return 'instagram';
  if (/google\.|bing\.|yandex\.|duckduckgo\./.test(r)) return 'google';
  if (/bardashtt\.com|bardashtt\.ir/.test(r)) return 'site';
  return 'other';
}

/**
 * آیا این درخواست باید شمرده شود؟ خروجی null یعنی نه، وگرنه اطلاعات ردیف.
 * خالص و بدون دیتابیس تا در میدل‌ور ارزان باشد.
 */
export function visitInfo({ method, pathname, headers }) {
  if (method !== 'GET') return null;
  const p = String(pathname || '/');
  if (SKIP_PREFIX.some((prefix) => p.startsWith(prefix))) return null;
  if (p === '/robots.txt' || p === '/sitemap.xml') return null;
  if (isScannerPath(p)) return null;

  // پیش‌بارگذاری لینک بازدید واقعی نیست.
  if (headers.get('next-router-prefetch') || headers.get('purpose') === 'prefetch' || headers.get('sec-purpose')?.includes('prefetch')) {
    return null;
  }

  const ua = String(headers.get('user-agent') || '');
  if (!ua || BOT_UA.test(ua)) return null;

  const forwarded = headers.get('x-forwarded-for') || headers.get('x-real-ip') || '';
  const ip = String(forwarded).split(',')[0].trim().slice(0, 64) || 'unknown';
  const visitorHash = createHash('sha256').update(`${SALT}|${ip}|${ua}`).digest('hex').slice(0, 32);

  return {
    day: tehranDay(),
    path: normalizeVisitPath(p),
    device: detectDevice(ua),
    source: visitSource(headers.get('referer')),
    visitorHash,
  };
}

/** ثبت یک بازدید. هرگز خطا را به بالادست پرتاب نمی‌کند. */
export async function recordSiteVisit(info) {
  if (!info) return false;
  try {
    await prisma.siteVisit.upsert({
      where: {
        day_path_visitorHash: { day: info.day, path: info.path, visitorHash: info.visitorHash },
      },
      create: {
        day: info.day,
        path: info.path,
        device: info.device,
        source: info.source,
        visitorHash: info.visitorHash,
      },
      update: { views: { increment: 1 }, lastAt: new Date() },
    });
    return true;
  } catch {
    return false;
  }
}

/** خلاصهٔ بازدید: بازهٔ روزها + آمار کلی. */
export async function siteStats({ days = 30 } = {}) {
  const today = tehranDay();
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  const fromDay = tehranDay(start);

  const [totals, daily, pages, sources, devices] = await Promise.all([
    prisma.$queryRaw`
      SELECT COALESCE(SUM("views"), 0)::int AS views,
             COUNT(DISTINCT "visitorHash")::int AS visitors,
             COUNT(DISTINCT "path")::int AS pages
      FROM "SiteVisit" WHERE "day" >= ${fromDay}`,
    prisma.$queryRaw`
      SELECT "day", SUM("views")::int AS views, COUNT(DISTINCT "visitorHash")::int AS visitors
      FROM "SiteVisit" WHERE "day" >= ${fromDay}
      GROUP BY "day" ORDER BY "day"`,
    prisma.$queryRaw`
      SELECT "path", SUM("views")::int AS views, COUNT(DISTINCT "visitorHash")::int AS visitors
      FROM "SiteVisit" WHERE "day" >= ${fromDay}
      GROUP BY "path" ORDER BY views DESC LIMIT 12`,
    prisma.$queryRaw`
      SELECT "source", SUM("views")::int AS views
      FROM "SiteVisit" WHERE "day" >= ${fromDay}
      GROUP BY "source" ORDER BY views DESC`,
    prisma.$queryRaw`
      SELECT "device", SUM("views")::int AS views
      FROM "SiteVisit" WHERE "day" >= ${fromDay}
      GROUP BY "device" ORDER BY views DESC`,
  ]);

  const [todayRow] = await prisma.$queryRaw`
    SELECT COALESCE(SUM("views"), 0)::int AS views, COUNT(DISTINCT "visitorHash")::int AS visitors
    FROM "SiteVisit" WHERE "day" = ${today}`;

  // ردیف‌های روزهای بی‌بازدید هم با صفر برگردند تا نمودار پیوسته باشد.
  const byDay = new Map(daily.map((r) => [r.day, r]));
  const series = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = tehranDay(d);
    const row = byDay.get(key);
    series.push({ day: key, views: row?.views || 0, visitors: row?.visitors || 0 });
  }

  return {
    totals: totals[0] || { views: 0, visitors: 0, pages: 0 },
    today: todayRow || { views: 0, visitors: 0 },
    series,
    pages,
    sources,
    devices,
  };
}
