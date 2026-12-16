import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { CONTENT_GROUPS, isKnownKey } from '@/lib/siteContent';
import { logAction } from '@/lib/audit';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!isManager(user)) return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  return { user };
}

export async function GET(request) {
  const g = await guard();
  if (g.error) return g.error;

  // صفحه‌های تخصصی (مثل «پیامک‌ها») فقط چند بخش را لازم دارند؛ بدون این فیلتر
  // کل رجیستری محتوا (بیش از ۱۰۰ کیلوبایت) دانلود می‌شد و صفحه را کند می‌کرد.
  const wanted = new URL(request.url).searchParams.get('groups');
  const only = wanted
    ? new Set(String(wanted).split(',').map((id) => id.trim()).filter(Boolean))
    : null;

  let rows = [];
  try { rows = await prisma.siteContent.findMany(); } catch { rows = []; }
  const saved = new Map(rows.map((r) => [r.key, r.value]));

  const groups = CONTENT_GROUPS
    .filter((grp) => !only || only.has(grp.id))
    .map((grp) => ({
      id: grp.id,
      title: grp.title,
      fields: grp.fields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        value: saved.has(f.key) ? saved.get(f.key) : f.default,
      })),
    }));
  return Response.json({ ok: true, groups });
}

export async function POST(request) {
  const g = await guard();
  if (g.error) return g.error;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const updates = body?.updates;
  if (!updates || typeof updates !== 'object') {
    return Response.json({ ok: false, error: 'داده‌ای برای ذخیره ارسال نشد.' }, { status: 400 });
  }

  const ops = [];
  const changedKeys = [];
  for (const [key, raw] of Object.entries(updates)) {
    if (!isKnownKey(key)) continue;
    const value = String(raw ?? '').slice(0, 8000);
    changedKeys.push(key);
    ops.push(
      prisma.siteContent.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    );
  }
  if (ops.length === 0) return Response.json({ ok: false, error: 'تغییری برای ذخیره یافت نشد.' }, { status: 400 });

  await prisma.$transaction(ops);
  await logAction(g.user, {
    action: 'content.update',
    targetType: 'siteContent',
    targetId: changedKeys.slice(0, 10).join('، '),
    summary: `${changedKeys.length} متن سایت ویرایش شد`,
  });
  return Response.json({ ok: true, saved: ops.length });
}
