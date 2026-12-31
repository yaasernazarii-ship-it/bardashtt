import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { clearTaughtCache, resolveUnknown } from '@/lib/botBrain';
import { safePath } from '@/lib/supportTone';

// آموزش پاسخ‌گوی ۲۴ ساعته از پنل.
//
// GET  → پاسخ‌های آموخته‌شده + پرسش‌های بی‌پاسخ
// POST → افزودن پاسخ جدید (و بستن پرسش بی‌پاسخ متناظر)
// PATCH→ ویرایش یک پاسخ
// DELETE → حذف یک پاسخ، یا نادیده‌گرفتن یک پرسش بی‌پاسخ

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

function serialize(a) {
  return {
    id: a.id,
    question: a.question,
    keywords: a.keywords || '',
    answer: a.answer,
    url: a.url || '',
    published: a.published,
    hits: a.hits,
    updatedAt: a.updatedAt.toISOString(),
  };
}

function clean(data = {}) {
  const question = String(data.question || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const answer = String(data.answer || '').trim().slice(0, 2000);
  const keywords = String(data.keywords || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  // فقط مسیرهای واقعی سایت پذیرفته می‌شوند؛ وگرنه پاسخ‌گو لینک ۴۰۴ می‌داد.
  const url = safePath(data.url) || null;
  return { question, answer, keywords: keywords || null, url };
}

export async function GET() {
  const g = await guard();
  if (g.error) return g.error;

  const [answers, unknowns] = await Promise.all([
    prisma.botAnswer.findMany({ orderBy: { updatedAt: 'desc' }, take: 300 }),
    prisma.botUnknown.findMany({ where: { answered: false }, orderBy: [{ count: 'desc' }, { lastSeenAt: 'desc' }], take: 100 }),
  ]);

  return Response.json({
    ok: true,
    answers: answers.map(serialize),
    unknowns: unknowns.map((u) => ({
      id: u.id,
      question: u.question,
      count: u.count,
      lastSeenAt: u.lastSeenAt.toISOString(),
    })),
  });
}

export async function POST(request) {
  const g = await guard();
  if (g.error) return g.error;

  const data = await request.json().catch(() => ({}));
  const { question, answer, keywords, url } = clean(data);
  if (question.length < 3) return Response.json({ ok: false, error: 'پرسش نمونه را بنویسید.' }, { status: 400 });
  if (answer.length < 10) return Response.json({ ok: false, error: 'پاسخ را کامل‌تر بنویسید.' }, { status: 400 });

  const created = await prisma.botAnswer.create({ data: { question, answer, keywords, url } });
  // پرسش بی‌پاسخی که همین حالا جواب گرفت، از فهرست آموزش خارج می‌شود.
  await resolveUnknown(String(data.unknownQuestion || question));
  clearTaughtCache();

  return Response.json({ ok: true, answer: serialize(created) });
}

export async function PATCH(request) {
  const g = await guard();
  if (g.error) return g.error;

  const data = await request.json().catch(() => ({}));
  const id = String(data.id || '').trim();
  if (!id) return Response.json({ ok: false, error: 'شناسه مشخص نیست.' }, { status: 400 });

  const patch = {};
  if (data.question !== undefined) patch.question = String(data.question).replace(/\s+/g, ' ').trim().slice(0, 300);
  if (data.answer !== undefined) patch.answer = String(data.answer).trim().slice(0, 2000);
  if (data.keywords !== undefined) patch.keywords = String(data.keywords).replace(/\s+/g, ' ').trim().slice(0, 300) || null;
  if (data.url !== undefined) patch.url = safePath(data.url) || null;
  if (data.published !== undefined) patch.published = Boolean(data.published);

  if (patch.answer !== undefined && patch.answer.length < 10) {
    return Response.json({ ok: false, error: 'پاسخ را کامل‌تر بنویسید.' }, { status: 400 });
  }

  const updated = await prisma.botAnswer.update({ where: { id }, data: patch });
  clearTaughtCache();
  return Response.json({ ok: true, answer: serialize(updated) });
}

export async function DELETE(request) {
  const g = await guard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const id = String(searchParams.get('id') || '').trim();
  const unknownId = String(searchParams.get('unknownId') || '').trim();

  // نادیده‌گرفتن یک پرسش بی‌پاسخ: از فهرست خارج می‌شود ولی حذف نمی‌شود تا
  // اگر دوباره پرسیده شد، دوباره دیده شود.
  if (unknownId) {
    await prisma.botUnknown.update({ where: { id: unknownId }, data: { answered: true } });
    return Response.json({ ok: true });
  }

  if (!id) return Response.json({ ok: false, error: 'شناسه مشخص نیست.' }, { status: 400 });
  await prisma.botAnswer.delete({ where: { id } }).catch(() => {});
  clearTaughtCache();
  return Response.json({ ok: true });
}
