// پاک‌سازی دوره‌ای نشست‌های منقضی.
// نشست‌ها با هر بازدید تمدید می‌شوند، اما رکورد منقضی هیچ‌وقت خودبه‌خود حذف نمی‌شد و
// جدول بی‌پایان رشد می‌کرد (۲۰۲۶-۱۲-۰۷: ۱۷۱ رکورد منقضی در برابر ۴۱ نشست فعال).
// این اسکریپت روزانه در کران اجرا می‌شود و فقط رکوردهای منقضی را حذف می‌کند؛
// هیچ نشست فعالی دست نمی‌خورد.
// اجرا: cd /var/www/bardasht-nextjs && node tools/session-cleanup.mjs
import 'dotenv/config';
import { prisma } from '../lib/prisma.js';
import { cleanupExpiredSessions } from '../lib/sessions.js';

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
    console.log(`${startedAt.toISOString()} session-cleanup: removed=${total}`);
  } catch (err) {
    console.error(`${startedAt.toISOString()} session-cleanup: ERROR`, err?.message || err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
