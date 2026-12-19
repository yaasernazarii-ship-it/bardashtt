import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { denyUnless } from '@/lib/play/admin';
import { getPublishedGame } from '@/lib/play/game';
import { timelineOf } from '@/lib/play/flow';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// قیف و ریزش هر لحظه. همهٔ اعداد از ردیف‌های واقعی ساخته می‌شوند.
export async function GET() {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-reports');
  if (denied) return denied;

  const [total, byStatus, byBand, leads, consults, games] = await Promise.all([
    prisma.playAttempt.count(),
    prisma.playAttempt.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.playAttempt.groupBy({ by: ['band'], _count: { _all: true } }),
    prisma.playLead.count(),
    prisma.playLead.count({ where: { consentConsult: true } }),
    prisma.playGame.findMany({ where: { status: 'published' }, select: { slug: true, title: true } }),
  ]);

  const statusCounts = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all]));
  const bandCounts = Object.fromEntries(byBand.map((r) => [r.band || 'none', r._count._all]));

  // ریزش هر لحظه: چند تلاش به این لحظه رسیده‌اند و چند نفر آن را بی‌پاسخ گذاشتند.
  let beats = [];
  const main = games[0];
  if (main) {
    const data = await getPublishedGame(main.slug);
    const timeline = data ? timelineOf(data.content) : [];
    const answers = await prisma.playAnswer.groupBy({
      by: ['beatKey', 'optionKey'],
      _count: { _all: true },
    });
    const reached = new Map();
    const answered = new Map();
    const skipped = new Map();
    for (const row of answers) {
      reached.set(row.beatKey, (reached.get(row.beatKey) || 0) + row._count._all);
      if (row.optionKey) answered.set(row.beatKey, (answered.get(row.beatKey) || 0) + row._count._all);
      else skipped.set(row.beatKey, (skipped.get(row.beatKey) || 0) + row._count._all);
    }
    beats = timeline.map((line, i) => ({
      index: i + 1,
      scenario: line.scenario.title,
      beat: line.beat.key,
      reached: reached.get(line.beat.key) || 0,
      answered: answered.get(line.beat.key) || 0,
      skipped: skipped.get(line.beat.key) || 0,
    }));
  }

  const completed = (statusCounts.completed || 0) + (statusCounts.flagged || 0);

  return Response.json({
    ok: true,
    totals: {
      started: total,
      completed,
      partial: statusCounts.partial || 0,
      active: statusCounts.active || 0,
      abandoned: statusCounts.abandoned || 0,
      flagged: statusCounts.flagged || 0,
      leads,
      consults,
      completionRate: total ? Math.round((completed / total) * 100) : 0,
      leadRate: total ? Math.round((leads / total) * 100) : 0,
    },
    bands: bandCounts,
    beats,
  });
}
