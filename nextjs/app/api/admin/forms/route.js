import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { randomSlug } from '@/lib/forms';
import { formViewStats } from '@/lib/formViews';

// فهرست و ساخت فرم‌ها. فقط مدیر/ادیتور دسترسی دارد.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const rows = await prisma.form.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 200,
    select: {
      id: true, slug: true, title: true, status: true, updatedAt: true,
      _count: { select: { responses: true } },
    },
  });

  const stats = await formViewStats(rows.map((f) => f.id));

  return Response.json({
    ok: true,
    forms: rows.map((f) => ({
      id: f.id,
      slug: f.slug,
      title: f.title,
      status: f.status,
      updatedAt: f.updatedAt.toISOString(),
      responses: f._count.responses,
      views: stats.get(f.id)?.views || 0,
      visitors: stats.get(f.id)?.visitors || 0,
      viewsToday: stats.get(f.id)?.today || 0,
    })),
  });
}

export async function POST(request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user)) return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const title = String(body?.title ?? '').trim().slice(0, 200);
  if (title.length < 2) return Response.json({ ok: false, error: 'عنوان فرم را بنویسید.' }, { status: 400 });

  // چند تلاش برای پیدا کردن آدرس یکتا؛ برخورد دوباره بسیار بعید است.
  let form = null;
  for (let attempt = 0; attempt < 5 && !form; attempt += 1) {
    try {
      form = await prisma.form.create({
        data: { slug: randomSlug(), title, createdById: user.id },
      });
    } catch {
      // آدرس تکراری؛ با مقدار تازه دوباره تلاش می‌کنیم.
    }
  }
  if (!form) return Response.json({ ok: false, error: 'ساخت فرم انجام نشد؛ دوباره تلاش کنید.' }, { status: 500 });

  return Response.json({ ok: true, form: { id: form.id, slug: form.slug, title: form.title, status: form.status } });
}
