import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { slugify } from '@/lib/slug';
import { SECTION_VALUES, SECTIONS } from '@/lib/sections';
import { BLOG_CATEGORY_VALUES } from '@/lib/blogCategories';
import { notifyAll } from '@/lib/notifications';
import { announcePost } from '@/lib/newsAnnouncer';
import { logAction } from '@/lib/audit';
import { randomBytes } from 'crypto';

function serialize(p) {
  return {
    id: p.id, title: p.title, slug: p.slug, section: p.section, category: p.category, excerpt: p.excerpt, body: p.body,
    coverImage: p.coverImage, images: p.images, sourceUrl: p.sourceUrl, aparatUrl: p.aparatUrl, audioUrl: p.audioUrl, published: p.published,
    publishAt: p.publishAt ? p.publishAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  };
}

// فقط نشانی کاملِ http/https پذیرفته می‌شود تا لینک خروجیِ کارت مطلب امن بماند.
function externalUrl(value) {
  const v = String(value || '').trim().slice(0, 500);
  return /^https?:\/\//i.test(v) ? v : null;
}

// تبدیل ورودیِ زمان انتشار به Date معتبر یا null (خالی = فوری).
function parsePublishAt(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function uniqueSlug(title) {
  let base = slugify(title);
  let slug = base;
  for (let i = 0; i < 5; i++) {
    const exists = await prisma.post.findUnique({ where: { slug } });
    if (!exists) return slug;
    slug = `${base}-${randomBytes(2).toString('hex')}`;
  }
  return `${base}-${Date.now()}`;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const posts = await prisma.post.findMany({ orderBy: { createdAt: 'desc' } });
  return Response.json({ ok: true, posts: posts.map(serialize) });
}

export async function POST(request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  try {
    const b = await request.json();
    const title = String(b.title || '').trim().slice(0, 200);
    const body = String(b.body || '').trim().slice(0, 20000);
    const hasMedia = Boolean((b.coverImage && String(b.coverImage).trim()) || (b.images && String(b.images).trim()) || (b.aparatUrl && String(b.aparatUrl).trim()) || (b.audioUrl && String(b.audioUrl).trim()));
    if (!title) return Response.json({ ok: false, error: 'عنوان الزامی است.' }, { status: 400 });
    // برای مطالب متنی (اخبار/مقاله) متن الزامی است؛ برای محتوای رسانه‌ای (عکس/ویدیو/صوت) کافی است رسانه باشد.
    if (!body && !hasMedia) return Response.json({ ok: false, error: 'یا متن مطلب را بنویسید یا عکس/ویدیو/صوت اضافه کنید.' }, { status: 400 });

    const section = SECTION_VALUES.includes(b.section) ? b.section : 'news';
    const category = section === 'blog' && BLOG_CATEGORY_VALUES.includes(b.category) ? b.category : null;
    const post = await prisma.post.create({
      data: {
        title,
        slug: await uniqueSlug(title),
        section,
        category,
        excerpt: b.excerpt ? String(b.excerpt).trim().slice(0, 300) : null,
        body,
        coverImage: b.coverImage ? String(b.coverImage).trim().slice(0, 500) : null,
        images: b.images ? String(b.images).trim().slice(0, 8000) : null,
        sourceUrl: externalUrl(b.sourceUrl),
        aparatUrl: b.aparatUrl ? String(b.aparatUrl).trim().slice(0, 500) : null,
        audioUrl: b.audioUrl ? String(b.audioUrl).trim().slice(0, 500) : null,
        published: b.published !== false,
        publishAt: parsePublishAt(b.publishAt),
        createdById: user.id,
      },
    });
    await logAction(user, {
      action: 'post.create', targetType: 'post', targetId: post.id, summary: `ثبت مطلب «${post.title}»`,
    });

    // اعلان همگانی هنگام انتشارِ مطلبِ زنده (نه پیش‌نویس و نه زمان‌بندیِ آینده)
    const live = post.published && (!post.publishAt || post.publishAt <= new Date());
    if (live) {
      const meta = SECTIONS.find((s) => s.value === post.section);
      const label = meta ? meta.label.replace(/\s*←\s*/g, ' - ') : 'سایت';
      // مطلبی که از سایت دیگری برداشته شده، اعلانش هم مستقیم به همان سایت می‌برد.
      const href = post.sourceUrl || (meta ? (meta.kind === 'article' ? `${meta.path}/${post.slug}` : meta.path) : null);
      await notifyAll({ title: `مطلب جدید در ${label}`, body: post.title, href, kind: 'content' });
      // انتشار خبر یا مقالهٔ مجله در کانال‌های پیام‌رسان بی‌درنگ و بدون انتظار برای تایمر؛
      // خطای انتشار نباید ذخیرهٔ مطلب را خراب کند.
      if (post.section === 'news' || post.section === 'blog') {
        announcePost(post.id).catch(() => {});
      }
    }

    return Response.json({ ok: true, post: serialize(post) });
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }
}
