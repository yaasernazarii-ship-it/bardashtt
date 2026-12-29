import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { announcePost, activeChannels } from '@/lib/newsAnnouncer';

// ارسال دستی یک مطلب (خبر یا مقالهٔ مجله) به کانال‌های پیام‌رسان از پنل مدیریت.
// body: { force } — force=true مطلبِ قبلاً ارسال‌شده را هم دوباره می‌فرستد.
export async function POST(request, { params }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const { id } = await params;
  let force = false;
  try {
    const b = await request.json();
    force = Boolean(b?.force);
  } catch { /* بدنهٔ خالی یعنی ارسال فقط اگر قبلاً نرفته باشد */ }

  const post = await prisma.post.findUnique({ where: { id }, select: { id: true, title: true, section: true } });
  if (!post) return Response.json({ ok: false, error: 'مطلب پیدا نشد.' }, { status: 404 });
  if (post.section !== 'news' && post.section !== 'blog') {
    return Response.json({ ok: false, error: 'فقط مطالب بخش‌های «اخبار» و «مجله برداشت» در کانال‌ها منتشر می‌شوند.' }, { status: 400 });
  }
  if (activeChannels().length === 0) {
    return Response.json({ ok: false, error: 'هیچ کانالی تنظیم نشده است.' }, { status: 400 });
  }

  const result = await announcePost(id, { force });
  if (result.skipped) {
    const reasons = {
      draft: 'این مطلب پیش‌نویس است؛ اول منتشرش کنید.',
      scheduled: 'زمان انتشار این مطلب هنوز نرسیده است.',
      'not-announceable': 'این مطلب در کانال‌ها منتشر نمی‌شود.',
    };
    return Response.json({ ok: false, error: reasons[result.skipped] || 'ارسال انجام نشد.' }, { status: 400 });
  }

  await logAction(user, {
    action: 'post.announce', targetType: 'post', targetId: id,
    summary: `ارسال دستی مطلب «${post.title}» به کانال‌ها`,
  });

  return Response.json(result, { status: result.ok ? 200 : 502 });
}
