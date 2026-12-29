import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { getPublishedGame, attemptAnswers, makeResultToken } from '@/lib/play/game';
import { scoreAttempt, resolveOutcome } from '@/lib/play/scoring';
import { clientIp, fail, json, sameOrigin } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// بستن اجرا و صدور توکن گزارش. محاسبه فقط از PlayAnswer انجام می‌شود؛ هیچ
// امتیازی از مرورگر پذیرفته نمی‌شود.
export async function POST(request, ctx) {
  if (!sameOrigin(request)) return fail('درخواست معتبر نیست.', 403);

  const ip = clientIp(request);
  const rateKey = `play:finish:${ip}`;
  if (await isLocked(rateKey, { max: 10 })) {
    return fail('تعداد درخواست‌ها زیاد بود. کمی صبر کن.', 429, 'rate');
  }
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const { slug } = await ctx.params;
  const gameData = await getPublishedGame(slug);
  if (!gameData) return fail('این بازی در دسترس نیست.', 404, 'not-found');

  let body = {};
  try { body = await request.json(); } catch { body = {}; }
  const attemptId = String(body.attemptId || '');

  const attempt = await prisma.playAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.gameId !== gameData.game.id) {
    return fail('این اجرا پیدا نشد.', 404, 'no-attempt');
  }

  // اجرای بسته‌شده: همان توکن، بدون محاسبهٔ دوباره.
  if (attempt.status !== 'active') {
    return json({ ok: true, resultToken: makeResultToken(attempt.id), already: true });
  }

  const answers = await attemptAnswers(attempt.id);
  const scoring = scoreAttempt(gameData.content, answers);
  const outcome = resolveOutcome(scoring, {
    ...gameData.scoringConfig,
    bands: gameData.content.bands,
  });

  const totalBeats = (gameData.content.scenarios || []).reduce((n, sc) => n + (sc.beats?.length || 0), 0);
  const fastLimit = gameData.scoringConfig?.flagFastRunMs ?? 30000;
  const flagged = scoring.answersCount >= totalBeats
    && (attempt.totalMs || 0) < fastLimit;

  const scenarioScores = Object.fromEntries(
    Object.entries(scoring.perScenario).map(([key, value]) => [key, Number.isFinite(value.index) ? Math.round(value.index) : null]),
  );

  await prisma.playAttempt.update({
    where: { id: attempt.id },
    data: {
      status: flagged ? 'flagged' : outcome.status,
      score: outcome.score,
      band: outcome.band,
      dimensions: Object.fromEntries(
        Object.entries(scoring.pct).map(([key, value]) => [key, Math.round(value * 10) / 10]),
      ),
      scenarioScores,
      answersCount: scoring.answersCount,
      unansweredCount: scoring.unansweredCount,
      silenceCount: scoring.silenceCount,
      completedAt: new Date(),
      lastSeenAt: new Date(),
    },
  });

  return json({
    ok: true,
    resultToken: makeResultToken(attempt.id),
    score: outcome.score,
    band: outcome.band,
    issued: outcome.issued,
  });
}
