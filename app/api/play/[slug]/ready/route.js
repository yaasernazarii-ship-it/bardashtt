import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { getPublishedGame } from '@/lib/play/game';
import { timelineOf } from '@/lib/play/flow';
import { beatDeadline, clientIp, fail, json, sameOrigin } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// «لحظه روی صفحه نشست». تایمر هر لحظه باید از لحظه‌ای شروع شود که بازیکن
// واقعاً آن را می‌بیند، نه از لحظهٔ ثبت پاسخ قبلی؛ وگرنه زمان خواندن واکنش و
// ایستگاه از همان ۴۰ ثانیهٔ لحظهٔ بعد کم می‌شود.
//
// فقط یک‌بار برای هر لحظه مسلح می‌شود: پس از هر پاسخ، مهلت null می‌شود و اولین
// درخواستِ آماده آن را می‌سازد. درخواست تکراری همان مهلت را برمی‌گرداند و
// تمدید نمی‌کند، تا کسی نتواند با تکرار درخواست زمان بخرد.
export async function POST(request, ctx) {
  if (!sameOrigin(request)) return fail('درخواست معتبر نیست.', 403);

  const ip = clientIp(request);
  const rateKey = `play:ready:${ip}`;
  if (await isLocked(rateKey, { max: 60 })) return fail('تعداد درخواست‌ها زیاد بود.', 429, 'rate');
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const { slug } = await ctx.params;
  const gameData = await getPublishedGame(slug);
  if (!gameData) return fail('این بازی در دسترس نیست.', 404, 'not-found');

  let body = {};
  try { body = await request.json(); } catch { return fail('درخواست نامعتبر است.', 400, 'bad-body'); }

  const attempt = await prisma.playAttempt.findUnique({ where: { id: String(body.attemptId || '') } });
  if (!attempt || attempt.gameId !== gameData.game.id) return fail('این اجرا پیدا نشد.', 404, 'no-attempt');

  const timeline = timelineOf(gameData.content);
  const line = timeline[attempt.cursor];
  if (!line) return fail('این اجرا به پایان رسیده است.', 409, 'finished');

  const beatKey = String(body.beatKey || '');
  if (beatKey && beatKey !== line.uid) {
    // درخواست کهنه (مثلاً درخواستی که پیش از ثبت پاسخ قبلی فرستاده شده): بی‌اثر.
    return json({ ok: true, ignored: true, beatKey: line.uid });
  }

  const seconds = gameData.content.secondsPerBeat || 40;
  const tolerance = gameData.scoringConfig?.toleranceSec ?? 2;

  if (attempt.beatDeadlineAt) {
    return json({ ok: true, armed: false, beatKey: line.uid, seconds, deadlineAt: attempt.beatDeadlineAt });
  }

  const timer = beatDeadline(seconds, tolerance);
  const updated = await prisma.playAttempt.update({
    where: { id: attempt.id },
    data: { beatStartedAt: timer.startedAt, beatDeadlineAt: timer.deadlineAt, lastSeenAt: new Date() },
  });

  return json({ ok: true, armed: true, beatKey: line.uid, seconds, deadlineAt: updated.beatDeadlineAt });
}
