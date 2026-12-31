import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { denyUnless } from '@/lib/play/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// سوابق بازیکنان — فقط داده‌های بی‌نام‌شدهٔ بازی؛ شماره اینجا نیست.
export async function GET(request) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-players');
  if (denied) return denied;

  const url = new URL(request.url);
  const status = String(url.searchParams.get('status') || '');
  const where = {};
  if (['active', 'completed', 'partial', 'abandoned', 'flagged'].includes(status)) where.status = status;

  const attempts = await prisma.playAttempt.findMany({
    where,
    orderBy: { startedAt: 'desc' },
    take: 300,
    select: {
      id: true,
      status: true,
      score: true,
      band: true,
      answersCount: true,
      unansweredCount: true,
      silenceCount: true,
      scenarioScores: true,
      startedAt: true,
      completedAt: true,
      totalMs: true,
    },
  });

  const games = await prisma.playGame.findMany({ select: { id: true, slug: true, title: true } });
  const gameById = Object.fromEntries(games.map((g) => [g.id, g]));

  const counts = await prisma.playAttempt.groupBy({ by: ['status'], _count: { _all: true } });

  return Response.json({
    ok: true,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    attempts: attempts.map((a) => ({
      ...a,
      startedAt: a.startedAt.toISOString(),
      completedAt: a.completedAt ? a.completedAt.toISOString() : null,
      game: gameById[a.gameId]?.title || '',
      slug: gameById[a.gameId]?.slug || '',
    })),
  });
}
