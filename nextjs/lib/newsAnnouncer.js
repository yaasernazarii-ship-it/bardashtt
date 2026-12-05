import { prisma } from '@/lib/prisma';
import { sendMessage as sendBaleMessage, sendToChannel as sendBaleChannel, channelId as baleChannelId } from '@/lib/bale';
import { eitaaConfig, sendEitaaMessage } from '@/lib/channels/eitaa';
import { rubikaConfig, sendRubikaMessage } from '@/lib/channels/rubika';
import { siteUrl } from '@/lib/siteUrl';

// انتشار خبرهای تازهٔ سایت در همهٔ کانال‌های پیام‌رسان به‌صورت خودکار.
// هر کانال فقط وقتی فعال است که توکن/شناسه‌اش در محیط تنظیم شده باشد؛ بقیه بی‌صدا
// نادیده گرفته می‌شوند تا نبودِ یک پیام‌رسان مانع انتشار در بقیه نشود.
// وضعیت انتشار هر کانال جدا ذخیره می‌شود، پس اگر مثلاً ایتا خطا بدهد، بله دوباره
// پیام تکراری نمی‌گیرد و فقط کانال ناموفق در اجرای بعدی دوباره تلاش می‌کند.
const LOOKBACK_DAYS = 14;
const MAX_PER_RUN = 5;

const CHANNELS = [
  {
    key: 'bale',
    label: 'بله',
    field: 'baleAnnouncedAt',
    enabled: () => Boolean(process.env.BALE_BOT_TOKEN && baleChannelId()),
    send: (text) => sendBaleChannel(text),
  },
  {
    key: 'eitaa',
    label: 'ایتا',
    field: 'eitaaAnnouncedAt',
    enabled: () => eitaaConfig().ok,
    send: (text) => sendEitaaMessage(text),
  },
  {
    key: 'rubika',
    label: 'روبیکا',
    field: 'rubikaAnnouncedAt',
    enabled: () => rubikaConfig().ok,
    send: (text) => sendRubikaMessage(text),
  },
];

// نسخهٔ فعال کانال‌ها؛ برای نمایش در گزارش و آزمایش دستی.
export function activeChannels() {
  return CHANNELS.filter((c) => c.enabled()).map((c) => ({ key: c.key, label: c.label }));
}

function channelText(post, site) {
  // مطلبی که از سایت دیگری برداشته شده، پیوندش هم به همان سایت می‌رود.
  const link = post.sourceUrl || `${site}/news/${post.slug}`;
  const lines = ['📰 خبر تازه در خانواده برداشت', '', post.title];
  if (post.excerpt) lines.push('', post.excerpt.slice(0, 400));
  lines.push('', link);
  return lines.join('\n');
}

async function pendingFor(channel, since) {
  const now = new Date();
  return prisma.post.findMany({
    where: {
      section: 'news',
      published: true,
      [channel.field]: null,
      createdAt: { gte: since },
      OR: [{ publishAt: null }, { publishAt: { lte: now } }],
    },
    orderBy: { createdAt: 'asc' },
    take: MAX_PER_RUN,
    select: { id: true, title: true, slug: true, excerpt: true, sourceUrl: true },
  });
}

// هشدار خصوصی به مدیر، تا قطع دسترسی ربات یا اتمام اعتبار در همان لحظه دیده شود
// و لازم نباشد کسی لاگ سرور را بگردد. شکست این هشدار نباید انتشار را متوقف کند.
async function alertAdmin(message) {
  try {
    await sendBaleMessage(message);
  } catch { /* بی‌اهمیت */ }
}

// وقتی یک پیام‌رسان تازه وصل می‌شود، همهٔ خبرهای گذشته «منتشرنشده» به نظر می‌رسند و
// یک‌جا در کانال می‌ریزند. اولین اجرای هر کانال، گذشته را «قبلاً رفته» علامت می‌زند
// تا فقط خبرهای تازه پس از اتصال منتشر شوند.
async function backfillIfNew(channel) {
  const announced = await prisma.post.count({
    where: { section: 'news', [channel.field]: { not: null } },
  });
  if (announced > 0) return false;

  await prisma.post.updateMany({
    where: { section: 'news', [channel.field]: null },
    data: { [channel.field]: new Date() },
  });
  return true;
}

export async function announcePendingNews() {
  const now = new Date();
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const site = await siteUrl();

  const report = {};
  for (const channel of CHANNELS) {
    if (!channel.enabled()) {
      report[channel.key] = { skipped: 'not-configured' };
      continue;
    }

    if (await backfillIfNew(channel)) {
      report[channel.key] = { sent: 0, failed: 0, backfilled: true };
      await alertAdmin(
        `✅ کانال ${channel.label} به انتشار خودکار خبر وصل شد.\n`
        + 'خبرهای قدیمی دوباره ارسال نمی‌شوند؛ از این پس هر خبر تازه خودکار منتشر می‌شود.',
      );
      continue;
    }

    const posts = await pendingFor(channel, since);
    let sent = 0;
    let failed = 0;
    let lastError = null;

    for (const post of posts) {
      const res = await channel.send(channelText(post, site));
      if (res?.ok) {
        await prisma.post.update({ where: { id: post.id }, data: { [channel.field]: new Date() } });
        sent += 1;
      } else {
        // ثبت نمی‌شود تا در اجرای بعدی دوباره تلاش شود و خبری از دست نرود.
        failed += 1;
        lastError = res?.raw?.description || res?.raw?.error || res?.error || `HTTP ${res?.status || '?'}`;
        break;
      }
    }

    report[channel.key] = { sent, failed };
    if (failed > 0) {
      await alertAdmin(
        `⚠️ ارسال خودکار خبر به کانال ${channel.label} انجام نشد.\n${lastError || ''}\n`
        + 'بررسی کنید ربات هنوز ادمین کانال است و اعتبار/توکن آن معتبر است.',
      );
    }
  }

  const sent = Object.values(report).reduce((sum, r) => sum + (r.sent || 0), 0);
  const failed = Object.values(report).reduce((sum, r) => sum + (r.failed || 0), 0);
  return { sent, failed, channels: report };
}
