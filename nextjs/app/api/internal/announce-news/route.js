import { timingSafeEqual } from 'node:crypto';
import { announcePendingNews } from '@/lib/newsAnnouncer';
import { activeChannels } from '@/lib/newsAnnouncer';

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
