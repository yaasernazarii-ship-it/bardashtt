import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { getPublishedGame } from '@/lib/play/game';
import { timelineOf, afterAnswer, reactionOf, stationOf } from '@/lib/play/flow';
import { scoreAttempt } from '@/lib/play/scoring';
import { buildStation } from '@/lib/play/report';
import { beatDeadline, clientIp, fail, json, sameOrigin } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ثبت یک تصمیم. ترتیب بررسی‌ها عمدی است: تلاش فعال → لحظهٔ جاری → گزینهٔ مجاز
// → تکراری نبودن → مهلت. پاسخ تکراری (رفرش شبکهٔ موبایل) همان نتیجهٔ قبلی را
// با ۲۰۰ برمی‌گرداند، نه خطا و نه ثبت دوباره.
export async function POST(request, ctx) {
  if (!sameOrigin(request)) return fail('درخواست معتبر نیست.', 403);

  const ip = clientIp(request);
  const rateKey = `play:beat:${ip}`;
  if (await isLocked(rateKey, { max: 60 })) {
    return fail('تعداد درخواست‌ها زیاد بود. کمی صبر کن.', 429, 'rate');
  }
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const { slug } = await ctx.params;
  const gameData = await getPublishedGame(slug);
  if (!gameData) return fail('این بازی در دسترس نیست.', 404, 'not-found');
  const { content } = gameData;

  let body = {};
  try { body = await request.json(); } catch { return fail('درخواست نامعتبر است.', 400, 'bad-body'); }

  const attemptId = String(body.attemptId || '');
  const beatKey = String(body.beatKey || '');
  const hasOption = body.optionKey !== undefined && body.optionKey !== null && body.optionKey !== '';
  const optionKey = hasOption ? String(body.optionKey) : null;
  const ms = Math.max(0, Math.min(Number(body.ms) || 0, 10 * 60 * 1000));

  const attempt = await prisma.playAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.gameId !== gameData.game.id) {
    return fail('این اجرا پیدا نشد.', 404, 'no-attempt');
  }

  const timeline = timelineOf(content);
  const at = timeline.findIndex((x) => x.uid === beatKey);
  if (at < 0) return fail('این لحظه در این بازی نیست.', 400, 'bad-beat');
  const line = timeline[at];

  // پاسخ تکراری: همان نتیجهٔ قبلی.
  const existing = await prisma.playAnswer.findUnique({
    where: { attemptId_beatKey: { attemptId, beatKey } },
  });
  if (existing) {
    const { reaction } = existing.optionKey
      ? reactionOf(line.beat, existing.optionKey, attempt.gender || 'female')
      : { reaction: '' };
    const after = afterAnswer(content, at, existing.mood || attempt.mood, attempt.gender || 'female');
    const station = after.station
      ? await stationWithStats(content, attempt.id, after.station, gameData)
      : null;
    return json({
      ok: true,
      duplicate: true,
      reaction,
      mood: existing.mood || attempt.mood,
      timedOut: !existing.optionKey,
      next: after.next,
      nextPrelude: after.nextPrelude,
      station,
      finished: after.finished,
    });
  }

  if (attempt.status !== 'active') {
    return fail('این اجرا بسته شده است.', 409, 'not-active');
  }
  if (attempt.cursor !== at) {
    return fail('این لحظهٔ جاری نیست.', 409, 'out-of-order');
  }

  // گزینه باید از گزینه‌های همین لحظه باشد (شامل سکوت).
  if (optionKey && !(line.beat.options || []).some((x) => x.key === optionKey)) {
    return fail('این گزینه در این لحظه نیست.', 400, 'bad-option');
  }

  // مهلت سمت سرور. اگر کلاینت هرگز «آماده» را صدا نزده باشد (مثلاً جاوااسکریپت
  // دیر بیدار شده)، همین‌جا مسلح می‌شود تا لحظهٔ اولِ صحنه بی‌دلیل بی‌پاسخ نشود.
  // پاسخِ دیررس هرگز خطا نمی‌دهد: همان لحظه بی‌پاسخ ثبت می‌شود و بازی جلو
  // می‌رود؛ وگرنه بازیکن برای همیشه در آن لحظه قفل می‌شد.
  let deadlineAt = attempt.beatDeadlineAt;
  if (!deadlineAt) {
    const timer = beatDeadline(content.secondsPerBeat || 40, gameData.scoringConfig?.toleranceSec ?? 2);
    deadlineAt = timer.deadlineAt;
    await prisma.playAttempt.update({
      where: { id: attemptId },
      data: { beatStartedAt: timer.startedAt, beatDeadlineAt: timer.deadlineAt },
    });
  }
  const late = Date.now() > new Date(deadlineAt).getTime();
  const givenKey = late ? null : optionKey;

  const { reaction, mood: nextMood } = givenKey
    ? reactionOf(line.beat, givenKey, attempt.gender || 'female')
    : { reaction: '', mood: attempt.mood };
  const resultingMood = givenKey ? (nextMood || 'neutral') : attempt.mood;

  await prisma.$transaction(async (tx) => {
    await tx.playAnswer.create({
      data: {
        attemptId,
        beatKey,
        optionKey: givenKey,
        mood: resultingMood,
        ms,
      },
    });
    await tx.playAttempt.update({
      where: { id: attemptId },
      data: {
        cursor: at + 1,
        mood: resultingMood,
        lastSeenAt: new Date(),
        // تایمر لحظهٔ بعد تا وقتی روی صفحه ننشسته، مسلح نمی‌شود.
        beatStartedAt: null,
        beatDeadlineAt: null,
        answersCount: { increment: givenKey ? 1 : 0 },
        unansweredCount: { increment: givenKey ? 0 : 1 },
        silenceCount: { increment: givenKey === 'silence' ? 1 : 0 },
        totalMs: { increment: ms },
      },
    });
  });

  const after = afterAnswer(content, at, resultingMood, attempt.gender || 'female');
  const station = after.station
    ? await stationWithStats(content, attemptId, after.station, gameData)
    : null;

  return json({
    ok: true,
    reaction,
    mood: resultingMood,
    timedOut: !givenKey,
    late,
    next: after.next,
    nextPrelude: after.nextPrelude,
    station,
    finished: after.finished,
  });
}

// ایستگاه: شاخص همان صحنه + قوی‌ترین محور + یک مشاهده.
async function stationWithStats(content, attemptId, station, gameData) {
  const rows = await prisma.playAnswer.findMany({ where: { attemptId } });
  const answers = new Map(rows.map((r) => [r.beatKey, r.optionKey]));
  const scoring = scoreAttempt(content, answers);
  const stats = buildStation({
    content,
    scoring,
    scenarioKey: station.key,
    station: stationOf(content, station.key),
  });
  return { ...station, stats };
}
