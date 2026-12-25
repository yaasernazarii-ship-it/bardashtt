import { prisma } from '@/lib/prisma';
import { readResultToken, attemptAnswers, builtinContent, getPublishedGame } from './game';
import { scoreAttempt, resolveOutcome } from './scoring';
import { buildReport } from './report';

// گزارش یک تلاش از روی توکن. همین تابع هم صفحهٔ گزارش را می‌سازد و هم API را،
// تا هر دو یک عدد و یک متن بدهند.
export async function loadReport(token) {
  const attemptId = readResultToken(token);
  if (!attemptId) return null;

  const attempt = await prisma.playAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) return null;
  if (attempt.status === 'active') return null;

  const game = await prisma.playGame.findUnique({ where: { id: attempt.gameId } });

  let content = builtinContent();
  let scoringConfig = {};
  let reportConfig = {};
  let gameMeta = { slug: 'acting', title: 'BARDASHT PLAY' };

  if (game) {
    gameMeta = { slug: game.slug, title: game.title };
    let version = null;
    if (attempt.versionId) {
      version = await prisma.playGameVersion.findUnique({ where: { id: attempt.versionId } }).catch(() => null);
    }
    if (!version) {
      version = await prisma.playGameVersion.findFirst({
        where: { gameId: game.id },
        orderBy: { version: 'desc' },
      });
    }
    if (version) {
      content = version.content || content;
      scoringConfig = version.scoringConfig || {};
      reportConfig = version.reportConfig || {};
    } else {
      content = game.draftContent || content;
      scoringConfig = game.scoringConfig || {};
      reportConfig = game.reportConfig || {};
    }
  }

  const answers = await attemptAnswers(attempt.id);
  const scoring = scoreAttempt(content, answers);
  const outcome = resolveOutcome(scoring, { ...scoringConfig, bands: content.bands });

  // عدد نمایش‌داده‌شده همان عدد ذخیره‌شدهٔ لحظهٔ بستن است؛ محاسبهٔ دوباره فقط
  // برای متن‌ها و محورهاست.
  const report = buildReport({ content, scoring, outcome, reportConfig });

  return {
    attempt: {
      id: attempt.id,
      status: attempt.status,
      score: attempt.score,
      band: attempt.band,
      gender: attempt.gender,
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      answersCount: attempt.answersCount,
      unansweredCount: attempt.unansweredCount,
      silenceCount: attempt.silenceCount,
    },
    game: gameMeta,
    report,
  };
}

export async function reportBySlug(slug, token) {
  const data = await loadReport(token);
  if (!data) return null;
  if (slug && data.game.slug !== slug) return null;
  return data;
}
