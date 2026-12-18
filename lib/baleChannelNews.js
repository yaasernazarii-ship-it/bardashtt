import { prisma } from '@/lib/prisma';
import { sendToChannel, channelId } from '@/lib/bale';
import { siteUrl } from '@/lib/siteUrl';

// هر خبری که تازه زنده شده و هنوز در کانال بله منتشر نشده را می‌فرستد.
// زمان‌بندی‌شده‌ها وقتی publishAt می‌گذرد همین‌جا پوشش داده می‌شوند، چون مسیر عمومی
// بدون اجرای هیچ فرایندی زنده می‌شود و رویداد «انتشار» در آن لحظه وجود ندارد.
const LOOKBACK_DAYS = 14;
const MAX_PER_RUN = 5;

function channelText(post, site) {
  // مطلبی که از سایت دیگری برداشته شده، پیوندش هم به همان سایت می‌رود.
  const link = post.sourceUrl || `${site}/news/${post.slug}`;
  const lines = ['📰 خبر تازه در خانواده برداشت', '', post.title];
  if (post.excerpt) lines.push('', post.excerpt.slice(0, 400));
  lines.push('', link);
  return lines.join('\n');
}

export async function announcePendingNews() {
  const now = new Date();
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);

  const posts = await prisma.post.findMany({
    where: {
      section: 'news',
      published: true,
      baleAnnouncedAt: null,
      createdAt: { gte: since },
      OR: [{ publishAt: null }, { publishAt: { lte: now } }],
    },
    orderBy: { createdAt: 'asc' },
    take: MAX_PER_RUN,
    select: { id: true, title: true, slug: true, excerpt: true, sourceUrl: true },
  });

  if (posts.length === 0) return { sent: 0, failed: 0 };

  const site = await siteUrl();
  let sent = 0;
  let failed = 0;

  for (const post of posts) {
    const res = await sendToChannel(channelText(post, site));
    if (res?.ok) {
      await prisma.post.update({ where: { id: post.id }, data: { baleAnnouncedAt: new Date() } });
      sent += 1;
    } else {
      // شکست یعنی ربات هنوز ادمین کانال نیست یا بله پاسخ نداده؛ ثبت نمی‌شود تا
      // در اجرای بعدی دوباره تلاش شود و خبری از دست نرود.
      failed += 1;
      break;
    }
  }

  return { sent, failed, channel: channelId() };
}
