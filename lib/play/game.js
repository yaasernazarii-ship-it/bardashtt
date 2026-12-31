import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { prisma } from '@/lib/prisma';
import {
  BUILTIN_GAME,
  BUILTIN_REPORT,
  BUILTIN_SCORING,
  SCENARIOS,
  AXES,
  BANDS,
  STATIONS,
} from './content';

// کوکی بازدیدکننده: ۳۲ بایت تصادفی، HttpOnly. هیچ IP یا شناسهٔ دیگری ذخیره
// نمی‌شود؛ حذف کوکی یعنی هویت تازه — این عمدی است، بازی نباید ردیابی کند.
export const PLAY_COOKIE = 'playVisitor';
export const PLAY_COOKIE_DAYS = 365;

const SECRET = process.env.PLAY_RESULT_SECRET
  || process.env.NEXTAUTH_SECRET
  || process.env.SESSION_SECRET
  || 'bardasht-play-result-v1';

export function newVisitorToken() {
  return randomBytes(32).toString('base64url');
}

export function hashVisitor(token) {
  return createHash('sha256').update(String(token || ''), 'utf8').digest('hex');
}

// توکن نتیجه: شناسهٔ تلاش + امضای HMAC. گزارش فقط با همین توکن باز می‌شود تا
// شمارش تلاش‌ها با تغییر شناسه ممکن نباشد.
export function makeResultToken(attemptId) {
  const sig = createHmac('sha256', SECRET).update(String(attemptId)).digest('base64url').slice(0, 24);
  return `${attemptId}.${sig}`;
}

export function readResultToken(token) {
  const raw = String(token || '');
  const i = raw.lastIndexOf('.');
  if (i <= 0) return null;
  const id = raw.slice(0, i);
  const sig = raw.slice(i + 1);
  const expected = createHmac('sha256', SECRET).update(id).digest('base64url').slice(0, 24);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return id;
}

function checksum(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function builtinContent() {
  return {
    schema: 1,
    axes: AXES,
    bands: BANDS,
    scenarios: SCENARIOS,
    stations: STATIONS,
    secondsPerBeat: BUILTIN_SCORING.secondsPerBeat,
  };
}

// بذر یک‌بارهٔ بازی. اگر هیچ بازی‌ای در دیتابیس نباشد، همین محتوای تأییدشده
// به‌عنوان نسخهٔ ۱ منتشر می‌شود تا /play از اولین درخواست کار کند و پنل هم
// از همان لحظه قابل ویرایش باشد. اگر قبلاً چیزی ساخته شده باشد، دست نمی‌خورد.
let seedPromise = null;
export async function ensurePlaySeed() {
  if (!seedPromise) {
    seedPromise = (async () => {
      const count = await prisma.playGame.count();
      if (count > 0) return null;
      const content = builtinContent();
      const scoringConfig = {
        minAnswersForScore: BUILTIN_SCORING.minAnswersForScore,
        maxUnansweredForScore: BUILTIN_SCORING.maxUnansweredForScore,
        maxInterruptions: BUILTIN_SCORING.maxInterruptions,
        flagFastRunMs: BUILTIN_SCORING.flagFastRunMs,
      };
      const reportConfig = { ...BUILTIN_REPORT };
      const game = await prisma.playGame.create({
        data: {
          slug: BUILTIN_GAME.slug,
          title: BUILTIN_GAME.title,
          tagline: BUILTIN_GAME.tagline,
          description: BUILTIN_GAME.description,
          coverImage: BUILTIN_GAME.coverImage,
          difficulty: BUILTIN_GAME.difficulty,
          estMinutes: BUILTIN_GAME.estMinutes,
          status: 'published',
          sortOrder: 0,
          courseKey: BUILTIN_GAME.courseKey,
          draftContent: content,
          scoringConfig,
          reportConfig,
        },
      });
      const version = await prisma.playGameVersion.create({
        data: {
          gameId: game.id,
          version: 1,
          content,
          scoringConfig,
          reportConfig,
          checksum: checksum({ content, scoringConfig, reportConfig }),
        },
      });
      await prisma.playGame.update({ where: { id: game.id }, data: { publishedVersionId: version.id } });
      return game;
    })().catch(() => {
      seedPromise = null; // در خطای موقت، دفعهٔ بعد دوباره تلاش می‌شود
      return null;
    });
  }
  return seedPromise;
}

function normalizeVersion(version) {
  return {
    versionId: version.id,
    content: version.content,
    scoringConfig: version.scoringConfig || {},
    reportConfig: version.reportConfig || {},
  };
}

// نسخهٔ منتشرشدهٔ یک بازی. اگر بازی در دیتابیس نبود، همان محتوای ثابت برمی‌گردد
// تا صفحه هرگز به‌خاطر نبودِ ردیف، خالی نشود.
export async function getPublishedGame(slug) {
  await ensurePlaySeed();
  const game = await prisma.playGame.findUnique({ where: { slug } });
  if (!game) {
    return {
      game: {
        ...BUILTIN_GAME,
        id: 'builtin',
        status: 'published',
        sortOrder: 0,
      },
      ...normalizeVersion({
        id: `builtin:${slug}:1`,
        content: builtinContent(),
        scoringConfig: BUILTIN_SCORING,
        reportConfig: BUILTIN_REPORT,
      }),
    };
  }
  if (game.status !== 'published') return null;

  let version = null;
  if (game.publishedVersionId) {
    version = await prisma.playGameVersion.findUnique({ where: { id: game.publishedVersionId } });
  }
  if (!version) {
    version = await prisma.playGameVersion.findFirst({ where: { gameId: game.id }, orderBy: { version: 'desc' } });
  }
  if (!version) {
    return {
      game,
      ...normalizeVersion({
        id: `builtin:${slug}:1`,
        content: game.draftContent || builtinContent(),
        scoringConfig: game.scoringConfig || BUILTIN_SCORING,
        reportConfig: game.reportConfig || BUILTIN_REPORT,
      }),
    };
  }
  return { game, ...normalizeVersion(version) };
}

export async function listPublishedGames() {
  await ensurePlaySeed();
  return prisma.playGame.findMany({
    where: { status: 'published' },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, slug: true, title: true, tagline: true, description: true, coverImage: true, difficulty: true, estMinutes: true, sortOrder: true },
  });
}

// تلاش فعال همین بازدیدکننده برای همین بازی — یک تلاش در هر لحظه.
export async function findActiveAttempt(visitorHash, gameId) {
  return prisma.playAttempt.findFirst({
    where: { visitorHash, gameId, status: 'active' },
    orderBy: { startedAt: 'desc' },
  });
}

export async function attemptAnswers(attemptId) {
  const rows = await prisma.playAnswer.findMany({ where: { attemptId }, orderBy: { createdAt: 'asc' } });
  const map = new Map();
  for (const row of rows) map.set(row.beatKey, row.optionKey);
  return map;
}

// ساختار مسیر: لحظه‌ها به ترتیب سفر صحنه‌ها. `cursor` شمارهٔ لحظهٔ جاری است.
export function buildTimeline(content) {
  const out = [];
  for (const sc of content.scenarios || []) {
    (sc.beats || []).forEach((beat, i) => {
      out.push({ scenario: sc, beat, indexInScenario: i });
    });
  }
  return out;
}

export function stationFor(content, scenarioKey) {
  return (content.stations || {})[scenarioKey] || null;
}

export function publicGame(game) {
  return {
    slug: game.slug,
    title: game.title,
    tagline: game.tagline,
    description: game.description,
    coverImage: game.coverImage,
    difficulty: game.difficulty,
    estMinutes: game.estMinutes,
  };
}
