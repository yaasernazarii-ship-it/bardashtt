// پاک‌سازی دوره‌ای نشست‌های منقضی و دادهٔ بازدیدِ بسیار قدیمی.
// نشست‌ها با هر بازدید تمدید می‌شوند، اما رکورد منقضی هیچ‌وقت خودبه‌خود حذف نمی‌شد و
// جدول بی‌پایان رشد می‌کرد (۲۰۲۶-۱۲-۰۷: ۱۷۱ رکورد منقضی در برابر ۴۱ نشست فعال).
// این اسکریپت روزانه در کران اجرا می‌شود و فقط رکوردهای منقضی را حذف می‌کند؛
// هیچ نشست فعالی دست نمی‌خورد.
// جدول SiteVisit هم با هر بازدیدکننده/مسیر/روز یک ردیف می‌گیرد و پنل حداکثر ۹۰ روز
// را نشان می‌دهد؛ ردیف‌های قدیمی‌تر از دو سال فقط فضا اشغال می‌کنند و حذف می‌شوند.
// اجرا: cd /var/www/bardasht-nextjs && node tools/session-cleanup.mjs
import 'dotenv/config';
import { prisma } from '../lib/prisma.js';
import { cleanupExpiredSessions } from '../lib/sessions.js';

const VISIT_KEEP_DAYS = 730;

// روز تهران (YYYY-MM-DD) برای مقایسهٔ رشته‌ای با ستون day.
function tehranDay(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(date);
}

async function main() {
  const startedAt = new Date();
  try {
    let total = 0;
    let removed;
    // دسته‌دسته تا اگر عقب‌افتادگی زیاد بود، همان اجرا کامل تمیز کند.
    do {
      removed = await cleanupExpiredSessions();
      total += removed;
    } while (removed > 0);

    const cutoff = new Date(startedAt.getTime() - VISIT_KEEP_DAYS * 86400000);
    const oldVisits = await prisma.siteVisit.deleteMany({
      where: { day: { lt: tehranDay(cutoff) } },
    });

    console.log(
      `${startedAt.toISOString()} session-cleanup: removed=${total} old_visits=${oldVisits.count}`
    );
  } catch (err) {
    console.error(`${startedAt.toISOString()} session-cleanup: ERROR`, err?.message || err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
