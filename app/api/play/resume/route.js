import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { visitorHashOnly } from '@/lib/play/api';
import { timelineOf } from '@/lib/play/flow';
import { getPublishedGame } from '@/lib/play/game';
import { clientIp, json } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// آیا این بازدیدکننده اجرای نیمه‌کاره دارد؟ برای تغییر متن دکمهٔ «شروع» به
// «ادامهٔ بازی» و نشان‌دادن صحنهٔ جاری.
export async function GET(request) {
  const ip = clientIp(request);
  const rateKey = `play:resume:${ip}`;
  if (await isLocked(rateKey, { max: 90 })) return json({ ok: true, attempt: null });
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  const visitorHash = await visitorHashOnly();
  if (!visitorHash) return json({ ok: true, attempt: null });

  const attempt = await prisma.playAttempt.findFirst({
    where: { visitorHash, status: 'active' },
    orderBy: { lastSeenAt: 'desc' },
  });
  if (!attempt) return json({ ok: true, attempt: null });

  const game = await prisma.playGame.findUnique({ where: { id: attempt.gameId }, select: { slug: true } });
  if (!game) return json({ ok: true, attempt: null });

  const gameData = await getPublishedGame(game.slug);
  if (!gameData) return json({ ok: true, attempt: null });

  const timeline = timelineOf(gameData.content);
  const line = timeline[attempt.cursor];
  if (!line) return json({ ok: true, attempt: null });

  const scenarioIndex = (gameData.content.scenarios || []).findIndex((s) => s.key === line.scenario.key) + 1;

  return json({
    ok: true,
    attempt: {
      slug: game.slug,
      scenarioKey: line.scenario.key,
      scenarioTitle: line.scenario.title,
      scenarioIndex,
      scenarioTotal: (gameData.content.scenarios || []).length,
      beatIndex: line.beatIndex + 1,
      beatTotal: timeline.length,
      answered: attempt.cursor,
    },
  });
}
