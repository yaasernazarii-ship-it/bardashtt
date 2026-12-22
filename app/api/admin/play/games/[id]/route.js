import { createHash } from 'crypto';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { denyUnless } from '@/lib/play/admin';
import { validateContent } from '@/lib/play/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const checksum = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function load(id) {
  const game = await prisma.playGame.findUnique({ where: { id } });
  if (!game) return null;
  const versions = await prisma.playGameVersion.findMany({
    where: { gameId: id },
    orderBy: { version: 'desc' },
    select: { id: true, version: true, publishedAt: true, checksum: true, publishedBy: true },
  });
  return { game, versions };
}

export async function GET(request, ctx) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-games');
  if (denied) return denied;

  const { id } = await ctx.params;
  const data = await load(id);
  if (!data) return Response.json({ ok: false, error: 'بازی پیدا نشد.' }, { status: 404 });

  const errors = validateContent(data.game.draftContent);
  const published = data.game.publishedVersionId
    ? data.versions.find((v) => v.id === data.game.publishedVersionId) || null
    : null;

  return Response.json({
    ok: true,
    game: {
      ...data.game,
      createdAt: data.game.createdAt.toISOString(),
      updatedAt: data.game.updatedAt.toISOString(),
    },
    versions: data.versions.map((v) => ({ ...v, publishedAt: v.publishedAt.toISOString() })),
    validation: errors,
    // اثر انگشت پیش‌نویس با همان فرمولِ لحظهٔ انتشار ساخته می‌شود تا پنل بتواند
    // بی‌درنگ بگوید «این ویرایش ذخیره شده» و «آیا با نسخهٔ منتشرشده فرق دارد».
    draftChecksum: checksum({
      content: data.game.draftContent,
      scoringConfig: data.game.scoringConfig,
      reportConfig: data.game.reportConfig,
    }),
    publishedChecksum: published ? published.checksum : null,
  });
}

export async function PUT(request, ctx) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-games');
  if (denied) return denied;

  const { id } = await ctx.params;
  const game = await prisma.playGame.findUnique({ where: { id } });
  if (!game) return Response.json({ ok: false, error: 'بازی پیدا نشد.' }, { status: 404 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const data = {};
  if (typeof body.title === 'string') data.title = body.title.trim().slice(0, 120);
  if (typeof body.tagline === 'string') data.tagline = body.tagline.trim().slice(0, 200) || null;
  if (typeof body.description === 'string') data.description = body.description.trim().slice(0, 600) || null;
  if (typeof body.difficulty === 'string' && ['easy', 'medium', 'hard'].includes(body.difficulty)) data.difficulty = body.difficulty;
  if (Number.isFinite(Number(body.estMinutes))) data.estMinutes = Math.max(1, Math.min(60, Math.round(Number(body.estMinutes))));
  if (Number.isFinite(Number(body.sortOrder))) data.sortOrder = Math.round(Number(body.sortOrder));
  if (typeof body.courseKey === 'string') data.courseKey = body.courseKey.slice(0, 8) || null;
  if (typeof body.coverImage === 'string' && body.coverImage.trim()) data.coverImage = body.coverImage.trim().slice(0, 300);

  if (body.draftContent && typeof body.draftContent === 'object') {
    data.draftContent = body.draftContent;
  }
  if (body.reportConfig && typeof body.reportConfig === 'object') {
    data.reportConfig = body.reportConfig;
  }

  const updated = await prisma.playGame.update({ where: { id }, data });
  await logAction(user, { action: 'play.game.save', targetType: 'PlayGame', targetId: id, summary: `ذخیرهٔ پیش‌نویس ${updated.title}` });

  const errors = validateContent(updated.draftContent);
  return Response.json({
    ok: true,
    validation: errors,
    updatedAt: updated.updatedAt.toISOString(),
    draftChecksum: checksum({
      content: updated.draftContent,
      scoringConfig: updated.scoringConfig,
      reportConfig: updated.reportConfig,
    }),
  });
}

export async function POST(request, ctx) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-games');
  if (denied) return denied;

  const { id } = await ctx.params;
  const game = await prisma.playGame.findUnique({ where: { id } });
  if (!game) return Response.json({ ok: false, error: 'بازی پیدا نشد.' }, { status: 404 });

  let body = {};
  try { body = await request.json(); } catch { body = {}; }
  const action = String(body.action || '');

  if (action === 'publish') {
    const errors = validateContent(game.draftContent);
    if (errors.length) {
      return Response.json({ ok: false, error: 'محتوای بازی هنوز آمادهٔ انتشار نیست.', errors }, { status: 422 });
    }
    const last = await prisma.playGameVersion.findFirst({ where: { gameId: id }, orderBy: { version: 'desc' } });
    const version = await prisma.playGameVersion.create({
      data: {
        gameId: id,
        version: (last?.version || 0) + 1,
        content: game.draftContent,
        scoringConfig: game.scoringConfig || {},
        reportConfig: game.reportConfig || {},
        publishedBy: user.id,
        checksum: checksum({ content: game.draftContent, scoringConfig: game.scoringConfig, reportConfig: game.reportConfig }),
      },
    });
    await prisma.playGame.update({
      where: { id },
      data: { status: 'published', publishedVersionId: version.id },
    });
    await logAction(user, { action: 'play.game.publish', targetType: 'PlayGame', targetId: id, summary: `انتشار نسخهٔ ${version.version} از ${game.title}` });
    return Response.json({ ok: true, version: version.version });
  }

  if (action === 'pause') {
    await prisma.playGame.update({ where: { id }, data: { status: 'paused' } });
    await logAction(user, { action: 'play.game.pause', targetType: 'PlayGame', targetId: id, summary: `توقف ${game.title}` });
    return Response.json({ ok: true });
  }

  if (action === 'activate') {
    if (!game.publishedVersionId) {
      return Response.json({ ok: false, error: 'این بازی هنوز نسخهٔ منتشرشده ندارد؛ اول منتشرش کن.' }, { status: 400 });
    }
    await prisma.playGame.update({ where: { id }, data: { status: 'published' } });
    await logAction(user, { action: 'play.game.activate', targetType: 'PlayGame', targetId: id, summary: `فعال‌سازی ${game.title}` });
    return Response.json({ ok: true });
  }

  if (action === 'archive') {
    await prisma.playGame.update({ where: { id }, data: { status: 'archived' } });
    await logAction(user, { action: 'play.game.archive', targetType: 'PlayGame', targetId: id, summary: `بایگانی ${game.title}` });
    return Response.json({ ok: true });
  }

  return Response.json({ ok: false, error: 'این عملیات شناخته نشد.' }, { status: 400 });
}

export async function DELETE(request, ctx) {
  const user = await getSessionUser();
  const denied = denyUnless(user, 'play-games');
  if (denied) return denied;

  const { id } = await ctx.params;
  const game = await prisma.playGame.findUnique({ where: { id } });
  if (!game) return Response.json({ ok: false, error: 'بازی پیدا نشد.' }, { status: 404 });

  const attempts = await prisma.playAttempt.count({ where: { gameId: id } });
  if (attempts > 0) {
    return Response.json({ ok: false, error: 'این بازی سابقهٔ اجرا دارد و حذف نمی‌شود؛ به‌جای حذف، بایگانی‌اش کن.' }, { status: 409 });
  }

  await prisma.playGameVersion.deleteMany({ where: { gameId: id } });
  await prisma.playGame.delete({ where: { id } });
  await logAction(user, { action: 'play.game.delete', targetType: 'PlayGame', targetId: id, summary: `حذف ${game.title}` });
  return Response.json({ ok: true });
}
