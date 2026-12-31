import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { getPublishedGame } from '@/lib/play/game';
import { timelineOf, payloadAt } from '@/lib/play/flow';
import { beatDeadline, clientIp, fail, json, sameOrigin } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// انتخاب پیش‌درآمد صحنه‌های دوم و سوم. این انتخاب امتیاز ندارد و فقط حال
// صحنه را می‌سازد؛ فقط وقتی پذیرفته می‌شود که نوبتِ اولین لحظهٔ همان صحنه باشد.
export async function POST(request, ctx) {
  if (!sameOrigin(request)) return fail('درخواست معتبر نیست.', 403);

  const ip = clientIp(request);
  const rateKey = `play:prelude:${ip}`;
  if (await isLocked(rateKey, { max: 20 })) return fail('تعداد درخواست‌ها زیاد بود.', 429, 'rate');
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const { slug } = await ctx.params;
  const gameData = await getPublishedGame(slug);
  if (!gameData) return fail('این بازی در دسترس نیست.', 404, 'not-found');

  let body = {};
  try { body = await request.json(); } catch { return fail('درخواست نامعتبر است.', 400, 'bad-body'); }

  const attempt = await prisma.playAttempt.findUnique({ where: { id: String(body.attemptId || '') } });
  if (!attempt || attempt.gameId !== gameData.game.id) return fail('این اجرا پیدا نشد.', 404, 'no-attempt');
  if (attempt.status !== 'active') return fail('این اجرا بسته شده است.', 409, 'not-active');

  const timeline = timelineOf(gameData.content);
  const line = timeline[attempt.cursor];
  if (!line) return fail('این اجرا به پایان رسیده است.', 409, 'finished');

  const scenario = line.scenario;
  const options = scenario.prelude?.options || [];
  const chosen = options.find((x) => x.key === body.preludeKey);
  if (!chosen) return fail('این گزینه در پیش‌درآمد نیست.', 400, 'bad-prelude');

  const seconds = gameData.content.secondsPerBeat || 40;
  const tolerance = gameData.scoringConfig?.toleranceSec ?? 2;
  const timer = beatDeadline(seconds, tolerance);

  const updated = await prisma.playAttempt.update({
    where: { id: attempt.id },
    data: {
      mood: chosen.mood || 'neutral',
      preludeKey: chosen.key,
      beatStartedAt: timer.startedAt,
      beatDeadlineAt: timer.deadlineAt,
      lastSeenAt: new Date(),
    },
  });

  const payload = payloadAt(gameData.content, updated.cursor, updated.mood, updated.gender || 'female');
  return json({ ok: true, mood: updated.mood, ...payload });
}
