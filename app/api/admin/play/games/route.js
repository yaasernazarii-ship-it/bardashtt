import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { denyUnless } from '@/lib/play/admin';
import { ensurePlaySeed, builtinContent } from '@/lib/play/game';
import { BUILTIN_SCORING, BUILTIN_REPORT } from '@/lib/play/content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-games');
  if (denied) return denied;

  await ensurePlaySeed();
  const games = await prisma.playGame.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });

  const counts = await prisma.playAttempt.groupBy({
    by: ['gameId', 'status'],
    _count: { _all: true },
  }).catch(() => []);

  const versions = await prisma.playGameVersion.groupBy({
    by: ['gameId'],
    _count: { _all: true },
    _max: { version: true },
  }).catch(() => []);

  const byGame = {};
  for (const row of counts) {
    byGame[row.gameId] = byGame[row.gameId] || {};
    byGame[row.gameId][row.status] = row._count._all;
  }
  const versionByGame = Object.fromEntries(versions.map((v) => [v.gameId, { count: v._count._all, latest: v._max.version }]));

  return Response.json({
    ok: true,
    games: games.map((g) => ({
      id: g.id,
      slug: g.slug,
      title: g.title,
      tagline: g.tagline,
      difficulty: g.difficulty,
      estMinutes: g.estMinutes,
      status: g.status,
      sortOrder: g.sortOrder,
      courseKey: g.courseKey,
      publishedVersionId: g.publishedVersionId,
      updatedAt: g.updatedAt.toISOString(),
      attempts: byGame[g.id] || {},
      versions: versionByGame[g.id] || { count: 0, latest: 0 },
    })),
  });
}

export async function POST(request) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-games');
  if (denied) return denied;

  let body = {};
  try { body = await request.json(); } catch { body = {}; }

  const slug = String(body.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const title = String(body.title || '').trim().slice(0, 120);
  if (!slug || slug.length < 2) return Response.json({ ok: false, error: 'نشانی بازی (slug) باید لاتین و حداقل دو نویسه باشد.' }, { status: 400 });
  if (!title) return Response.json({ ok: false, error: 'عنوان بازی الزامی است.' }, { status: 400 });

  const exists = await prisma.playGame.findUnique({ where: { slug } });
  if (exists) return Response.json({ ok: false, error: 'این نشانی قبلاً استفاده شده است.' }, { status: 409 });

  const source = body.copyFrom
    ? await prisma.playGame.findUnique({ where: { id: String(body.copyFrom) } })
    : null;

  const content = source?.draftContent || builtinContent();
  const scoringConfig = source?.scoringConfig || {
    minAnswersForScore: BUILTIN_SCORING.minAnswersForScore,
    maxUnansweredForScore: BUILTIN_SCORING.maxUnansweredForScore,
    maxInterruptions: BUILTIN_SCORING.maxInterruptions,
    flagFastRunMs: BUILTIN_SCORING.flagFastRunMs,
  };
  const reportConfig = source?.reportConfig || { ...BUILTIN_REPORT };

  const game = await prisma.playGame.create({
    data: {
      slug,
      title,
      tagline: String(body.tagline || '').slice(0, 200) || null,
      description: String(body.description || '').slice(0, 600) || null,
      coverImage: '/play/hero.jpg',
      difficulty: 'medium',
      estMinutes: 10,
      status: 'draft',
      sortOrder: (await prisma.playGame.count()) + 1,
      courseKey: '01',
      draftContent: content,
      scoringConfig,
      reportConfig,
      createdById: user.id,
    },
  });

  await logAction(user, { action: 'play.game.create', targetType: 'PlayGame', targetId: game.id, summary: `ساخت بازی ${title}` });
  return Response.json({ ok: true, id: game.id });
}
