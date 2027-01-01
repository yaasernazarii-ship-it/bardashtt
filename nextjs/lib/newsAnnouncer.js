import { prisma } from '@/lib/prisma';
import { sendMessage as sendBaleMessage, sendToChannel as sendBaleChannel, sendPhotoToChannel as sendBalePhoto, channelId as baleChannelId } from '@/lib/bale';
import { eitaaConfig, sendEitaaMessage, sendEitaaPhoto } from '@/lib/channels/eitaa';
import { rubikaConfig, sendRubikaMessage, sendRubikaPhoto } from '@/lib/channels/rubika';
import { loadCoverImage } from '@/lib/channels/media';
import { siteUrl } from '@/lib/siteUrl';

// انتشار خبرهای تازهٔ سایت در همهٔ کانال‌های پیام‌رسان به‌صورت خودکار، با همان
// کاور و متنی که در سایت دیده می‌شود. هر کانال فقط وقتی فعال است که توکن/شناسه‌اش
// در محیط تنظیم شده باشد؛ نبودِ یک پیام‌رسان مانع بقیه نمی‌شود.
// وضعیت انتشار هر کانال جدا ذخیره می‌شود، پس اگر مثلاً ایتا خطا بدهد، بله دوباره
// پیام تکراری نمی‌گیرد و فقط کانال ناموفق در اجرای بعدی دوباره تلاش می‌کند.
const LOOKBACK_DAYS = 14;
const MAX_PER_RUN = 5;
// محدودیت متن پیام پیام‌رسان‌ها (بله ۴۰۹۶ و روبیکا/ایتا نزدیک همین). متن بلندتر
// با پیوند «متن کامل» کوتاه می‌شود تا ارسال رد نشود.
const TEXT_LIMIT = 3800;
// بخش‌هایی که مطالبشان در کانال‌ها منتشر می‌شود: خبرها و مقاله‌های مجله.
const ANNOUNCE_SECTIONS = ['news', 'blog'];
// خلاصهٔ مقاله در کانال کوتاه است تا همراه لینک مقاله و لینک دوره/ثبت‌نام در
// کپشن کوتاه ایتا و روبیکا (۱۰۰۰ کاراکتر) هم جا شود و پیام دوم لازم نشود.
const BLOG_SUMMARY_CHARS = 350;

const CHANNELS = [
  {
    key: 'bale',
    label: 'بله',
    field: 'baleAnnouncedAt',
    // بله متن بلند را در کپشن عکس می‌پذیرد (تا ۴۰۹۶ کاراکتر).
    captionLimit: 4000,
    enabled: () => Boolean(process.env.BALE_BOT_TOKEN && baleChannelId()),
    sendText: (text) => sendBaleChannel(text),
    sendPhoto: (text, image) => sendBalePhoto(image.buffer, image.filename, text, image.contentType),
  },
  {
    key: 'eitaa',
    label: 'ایتا',
    field: 'eitaaAnnouncedAt',
    // کپشن فایل در ایتا کوتاه است؛ متن بلند در پیام جدا می‌رود.
    captionLimit: 1000,
    enabled: () => eitaaConfig().ok,
    sendText: (text) => sendEitaaMessage(text),
    sendPhoto: (text, image) => sendEitaaPhoto(text, image),
  },
  {
    key: 'rubika',
    label: 'روبیکا',
    field: 'rubikaAnnouncedAt',
    captionLimit: 1000,
    enabled: () => rubikaConfig().ok,
    sendText: (text) => sendRubikaMessage(text),
    sendPhoto: (text, image) => sendRubikaPhoto(text, image),
  },
];

// نسخهٔ فعال کانال‌ها؛ برای نمایش در گزارش و آزمایش دستی.
export function activeChannels() {
  return CHANNELS.filter((c) => c.enabled()).map((c) => ({ key: c.key, label: c.label }));
}

// متن خبر مثل صفحهٔ سایت: تیتر، پاراگراف‌ها و تیترهای «## » بدون علامت‌های مارک‌داون.
function bodyText(body) {
  const blocks = String(body || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith('### ')) return `▍ ${line.slice(4)}`;
      if (line.startsWith('## ')) return `▍ ${line.slice(3)}`;
      return line.replace(/^#\s+/, '▍ ');
    })
    // مارک‌داون سایت در پیام‌رسان‌ها خام دیده می‌شود؛ متن ساده و خوانا می‌فرستیم.
    .map((line) => line
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1'));
  return blocks.join('\n\n');
}

function isBlog(post) {
  return post?.section === 'blog';
}

function postPath(post) {
  return isBlog(post) ? `/blog/${post.slug}` : `/news/${post.slug}`;
}

function postIcon(post) {
  return isBlog(post) ? '📝' : '📰';
}

// پایان پیام مقاله: خواننده را به دوره‌های بازیگری و ثبت‌نام رایگان می‌رساند.
function blogCta(site) {
  return `🎓 دوره‌های بازیگری برداشت:\n${site}/courses\n\n✍️ ثبت‌نام رایگان:\n${site}/register`;
}

function postText(post, site) {
  const link = post.sourceUrl || `${site}${postPath(post)}`;

  if (isBlog(post)) {
    const head = `${postIcon(post)} ${post.title}`;
    const summary = bodyText(post.excerpt || post.body).slice(0, BLOG_SUMMARY_CHARS).trim();
    const tail = `ادامهٔ مقاله:\n${link}\n\n${blogCta(site)}`;
    const full = [head, summary, tail].filter(Boolean).join('\n\n');
    if (full.length <= TEXT_LIMIT) return full;

    const room = TEXT_LIMIT - (head.length + tail.length + 40);
    return `${head}\n\n${summary.slice(0, Math.max(room, 120)).trimEnd()}…\n\n${tail}`;
  }

  const body = bodyText(post.body);
  const head = `📰 ${post.title}`;
  const full = [head, body, link].filter(Boolean).join('\n\n');
  if (full.length <= TEXT_LIMIT) return full;

  const room = TEXT_LIMIT - (head.length + link.length + 40);
  return `${head}\n\n${body.slice(0, Math.max(room, 200)).trimEnd()}…\n\nادامهٔ خبر:\n${link}`;
}

// هر پیام‌رسان شکل خطای متفاوتی دارد؛ پیام خوانا برای لاگ و هشدار مدیر یکسان می‌شود.
function reason(res) {
  if (!res) return 'unknown';
  const raw = res.raw || res;
  return res.error || raw.description || raw.error || raw.message || `HTTP ${res.status || '?'}`;
}

async function pendingFor(channel, since) {
  const now = new Date();
  return prisma.post.findMany({
    where: {
      section: { in: ANNOUNCE_SECTIONS },
      published: true,
      [channel.field]: null,
      createdAt: { gte: since },
      OR: [{ publishAt: null }, { publishAt: { lte: now } }],
    },
    orderBy: { createdAt: 'asc' },
    take: MAX_PER_RUN,
    select: { id: true, title: true, slug: true, section: true, excerpt: true, body: true, coverImage: true, sourceUrl: true },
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
    where: { section: { in: ANNOUNCE_SECTIONS }, [channel.field]: { not: null } },
  });
  if (announced > 0) return false;

  await prisma.post.updateMany({
    where: { section: { in: ANNOUNCE_SECTIONS }, [channel.field]: null },
    data: { [channel.field]: new Date() },
  });
  return true;
}

// یک خبر را در یک کانال منتشر می‌کند، همیشه با عکس کاور و متن کامل.
// اگر سقف کپشن پیام‌رسان کمتر از متن خبر بود، عکس با تیتر می‌رود و متن کامل در
// پیامی جداگانه؛ در هر دو حالت چیزی از متن حذف نمی‌شود.
async function deliverOnce(channel, post, site) {
  const text = postText(post, site);
  let image = null;
  try {
    image = post.coverImage ? await loadCoverImage(post.coverImage) : null;
  } catch { /* بی‌کاور می‌رود */ }

  if (!image) {
    const res = await channel.sendText(text);
    return { ok: Boolean(res?.ok), hasCover: false, error: res?.ok ? undefined : reason(res) };
  }

  const fits = text.length <= (channel.captionLimit || 1000);
  const caption = fits ? text : `${postIcon(post)} ${post.title}`;
  const photo = await channel.sendPhoto(caption, image);
  if (!photo?.ok) {
    // ارسال عکس نشد؛ خبر بدون کاور می‌رود تا انتشار از دست نرود.
    const fallback = await channel.sendText(text);
    return {
      ok: Boolean(fallback?.ok),
      hasCover: false,
      error: fallback?.ok ? undefined : reason(fallback),
      photoError: reason(photo),
    };
  }
  if (fits) return { ok: true, hasCover: true };

  const followUp = await channel.sendText(text);
  return {
    ok: true,
    hasCover: true,
    partial: !followUp?.ok,
    error: followUp?.ok ? undefined : reason(followUp),
  };
}

// قطعی یا کندی شبکهٔ پیام‌رسان (مثلاً timeout اتصال به بله) نباید کل درخواست را
// با ۵۰۰ بشکند؛ همان «ناموفق» برمی‌گردد تا در اجرای بعدی دوباره تلاش شود.
async function deliver(channel, post, site) {
  try {
    return await deliverOnce(channel, post, site);
  } catch (err) {
    return { ok: false, hasCover: false, error: `network: ${err?.message || err}` };
  }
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
        `✅ کانال ${channel.label} به انتشار خودکار مطلب وصل شد.\n`
        + 'مطالب قدیمی دوباره ارسال نمی‌شوند؛ از این پس هر خبر و مقالهٔ تازه خودکار منتشر می‌شود.',
      );
      continue;
    }

    const posts = await pendingFor(channel, since);
    let sent = 0;
    let failed = 0;
    let lastError = null;

    for (const post of posts) {
      const res = await deliver(channel, post, site);
      if (res.ok) {
        await prisma.post.update({ where: { id: post.id }, data: { [channel.field]: new Date() } });
        sent += 1;
        if (res.partial) lastError = `تصویر ارسال شد اما متن کامل نرفت: ${res.error || ''}`;
      } else {
        // ثبت نمی‌شود تا در اجرای بعدی دوباره تلاش شود و خبری از دست نرود.
        failed += 1;
        lastError = res.error || 'unknown';
        break;
      }
    }

    report[channel.key] = { sent, failed };
    if (failed > 0) {
      await alertAdmin(
        `⚠️ ارسال خودکار مطلب به کانال ${channel.label} انجام نشد.\n${lastError || ''}\n`
        + 'بررسی کنید ربات هنوز ادمین کانال است و اعتبار/توکن آن معتبر است.',
      );
    }
  }

  const sent = Object.values(report).reduce((sum, r) => sum + (r.sent || 0), 0);
  const failed = Object.values(report).reduce((sum, r) => sum + (r.failed || 0), 0);
  return { sent, failed, channels: report };
}

// ارسال آزمایشی یک مطلب مشخص یا آخرین مطلب، برای بررسی اتصال کانال‌ها.
export async function announceOne(channelKeys, postId) {
  const site = await siteUrl();
  const post = postId
    ? await prisma.post.findUnique({ where: { id: postId } })
    : await prisma.post.findFirst({ where: { section: { in: ANNOUNCE_SECTIONS }, published: true }, orderBy: { createdAt: 'desc' } });
  if (!post) return { ok: false, error: 'مطلبی برای ارسال پیدا نشد' };

  const results = {};

  for (const channel of CHANNELS) {
    if (!channelKeys.includes(channel.key)) continue;
    if (!channel.enabled()) {
      results[channel.key] = { ok: false, error: 'not-configured' };
      continue;
    }
    const res = await deliver(channel, post, site);
    // ارسال آزمایشی هم مثل ارسال واقعی ثبت می‌شود؛ وگرنه تایمر همان خبر را
    // در اجرای بعدی دوباره می‌فرستد و پیام تکراری در کانال می‌نشیند.
    if (res.ok) {
      await prisma.post.update({ where: { id: post.id }, data: { [channel.field]: new Date() } });
    }
    results[channel.key] = res;
  }

  return { ok: Object.values(results).some((r) => r.ok), post: { id: post.id, title: post.title }, results };
}

// انتشار بی‌درنگ یک خبر مشخص در همهٔ کانال‌ها، بدون انتظار برای تایمر.
// همین تابع پس از انتشار/ویرایش خبر از پنل مدیریت صدا زده می‌شود؛ اگر خبر
// زمان‌بندی‌شده باشد (publishAt آینده) یا منتشرنشده باشد کاری نمی‌کند.
// با force=true (دکمهٔ «ارسال در کانال‌ها») حتی خبر قبلاً ارسال‌شده هم دوباره می‌رود.
export async function announcePost(postId, { force = false } = {}) {
  const now = new Date();
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) return { ok: false, error: 'مطلب پیدا نشد' };
  if (!ANNOUNCE_SECTIONS.includes(post.section)) return { ok: false, skipped: 'not-announceable' };
  if (!post.published) return { ok: false, skipped: 'draft' };
  if (post.publishAt && post.publishAt > now) return { ok: false, skipped: 'scheduled' };

  const site = await siteUrl();
  const results = {};

  for (const channel of CHANNELS) {
    if (!channel.enabled()) {
      results[channel.key] = { skipped: 'not-configured' };
      continue;
    }
    if (!force && post[channel.field]) {
      results[channel.key] = { skipped: 'already-announced' };
      continue;
    }

    const res = await deliver(channel, post, site);
    if (res.ok) {
      await prisma.post.update({ where: { id: post.id }, data: { [channel.field]: new Date() } });
      results[channel.key] = res;
    } else {
      results[channel.key] = res;
      await alertAdmin(
        `⚠️ ارسال خودکار مطلب «${post.title}» به کانال ${channel.label} انجام نشد.\n${res.error || ''}`,
      );
    }
  }

  const ok = Object.values(results).some((r) => r.ok);
  return { ok, post: { id: post.id, title: post.title }, results };
}
