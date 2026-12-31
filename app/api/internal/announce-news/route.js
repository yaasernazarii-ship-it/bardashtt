import { timingSafeEqual } from 'node:crypto';
import { announcePendingNews, announceOne, announcePost, activeChannels } from '@/lib/newsAnnouncer';

// همان الگوی امنیتی صف پیامک: فقط با راز مشترک در هدر Authorization.
function authorized(request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!secret || !supplied) return false;
  const expected = Buffer.from(secret);
  const given = Buffer.from(supplied);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function POST(request) {
  if (!authorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  // ?post=<id> یک مطلب مشخص (خبر یا مقالهٔ مجله) را (با force=1 حتی اگر قبلاً رفته) بی‌درنگ می‌فرستد؛
  // بدون آن، همهٔ مطالب در انتظار طبق روال بررسی می‌شوند.
  const url = new URL(request.url);
  const postId = url.searchParams.get('post');
  if (postId) {
    const force = url.searchParams.get('force') === '1';
    const result = await announcePost(postId, { force });
    return Response.json(result, { status: result.ok ? 200 : 502 });
  }

  const result = await announcePendingNews();
  return Response.json({ ok: true, ...result });
}

// گزارش وضعیت بدون ارسال چیزی؛ برای بررسی «کدام کانال‌ها تنظیم شده‌اند».
export async function GET(request) {
  if (!authorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  return Response.json({ ok: true, channels: activeChannels() });
}

// ارسال آزمایشی به کانال‌های خواسته‌شده (?channels=bale,eitaa و اختیاری ?post=<id>)
// برای بررسی اتصال بدون انتظار برای خبر تازه. وضعیت «منتشرشده» را تغییر نمی‌دهد.
export async function PUT(request) {
  if (!authorized(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const url = new URL(request.url);
  const requested = (url.searchParams.get('channels') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const keys = requested.length ? requested : activeChannels().map((c) => c.key);
  const postId = url.searchParams.get('post') || undefined;

  const result = await announceOne(keys, postId);
  return Response.json(result, { status: result.ok ? 200 : 502 });
}
