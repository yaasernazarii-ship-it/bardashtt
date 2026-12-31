import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { getPublishedGame, findActiveAttempt } from '@/lib/play/game';
import { payloadAt } from '@/lib/play/flow';
import { beatDeadline, clientIp, fail, json, sameOrigin, visitorFromRequest } from '@/lib/play/api';
import { getSessionUser } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// شروع یا ادامهٔ بازی. یک تلاش فعال برای هر (بازدیدکننده، بازی)؛ اگر باشد،
// همان برمی‌گردد و فقط تایمر لحظهٔ جاری از نو تنظیم می‌شود.
export async function POST(request, ctx) {
  if (!sameOrigin(request)) return fail('درخواست معتبر نیست.', 403);

  const ip = clientIp(request);
  const rateKey = `play:start:${ip}`;
  if (await isLocked(rateKey, { max: 8 })) {
    return fail('تعداد شروع‌های بازی زیاد بود. کمی بعد دوباره تلاش کن.', 429, 'rate');
  }
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const { slug } = await ctx.params;
  const gameData = await getPublishedGame(slug);
  if (!gameData) return fail('این بازی در دسترس نیست.', 404, 'not-found');

  const { game, content, versionId, scoringConfig } = gameData;

  let body = {};
  try { body = await request.json(); } catch { body = {}; }

  const gender = body.gender === 'male' ? 'male' : 'female';
  const restart = body.restart === true;
  const { visitorHash } = await visitorFromRequest();
  const user = await getSessionUser().catch(() => null);

  const seconds = content.secondsPerBeat || 40;
  const tolerance = scoringConfig?.toleranceSec ?? 2;
  const timer = beatDeadline(seconds, tolerance);

  let attempt = await findActiveAttempt(visitorHash, game.id);

  if (attempt && restart) {
    await prisma.playAttempt.update({
      where: { id: attempt.id },
      data: { status: 'abandoned', lastSeenAt: new Date() },
    });
    attempt = null;
  }

  if (attempt) {
    const resumed = await prisma.playAttempt.update({
      where: { id: attempt.id },
      data: {
        beatStartedAt: timer.startedAt,
        beatDeadlineAt: timer.deadlineAt,
        interruptionCount: { increment: 1 },
        lastSeenAt: new Date(),
        gender,
      },
    });
    const payload = payloadAt(content, resumed.cursor, resumed.mood, gender);
    return json({
      ok: true,
      attemptId: resumed.id,
      resumed: true,
      mood: resumed.mood,
      ...payload,
    });
  }

  // پیش‌درآمد: فقط حال صحنه را می‌سازد و امتیاز ندارد.
  const firstScenario = (content.scenarios || [])[0];
  const preludeOptions = firstScenario?.prelude?.options || [];
  const preludeKey = preludeOptions.some((x) => x.key === body.preludeKey) ? body.preludeKey : (preludeOptions[1]?.key || preludeOptions[0]?.key || null);
  const prelude = preludeOptions.find((x) => x.key === preludeKey);
  const mood = prelude?.mood || 'neutral';

  const created = await prisma.playAttempt.create({
    data: {
      gameId: game.id,
      versionId,
      userId: user?.id || null,
      visitorHash,
      status: 'active',
      cursor: 0,
      preludeKey,
      gender,
      mood,
      beatStartedAt: timer.startedAt,
      beatDeadlineAt: timer.deadlineAt,
      source: typeof body.source === 'string' ? body.source.slice(0, 80) : null,
    },
  });

  const payload = payloadAt(content, 0, mood, gender);
  return json({ ok: true, attemptId: created.id, resumed: false, mood, ...payload });
}
