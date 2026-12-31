import {
  lettersGuard,
  prisma,
  clampText,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { COUNTERPARTY_TYPES } from '@/lib/letters';

export const runtime = 'nodejs';

const TYPE_KEYS = new Set(COUNTERPARTY_TYPES.map((t) => t.key));

function cpRow(c) {
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    nationalId: c.nationalId || '',
    phone: c.phone || '',
    email: c.email || '',
    address: c.address || '',
    postalCode: c.postalCode || '',
    representative: c.representative || '',
    contactTitle: c.contactTitle || '',
    notes: c.notes || '',
    active: c.active !== false,
    createdAt: c.createdAt,
  };
}

// ویرایش طرف مکاتبه؛ فقط مدیر کامل
export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'تغییر فهرست طرف‌های مکاتبه فقط برای مدیر کامل است.' }, { status: 403 });
  }
  const { id } = await params;
  const cp = await prisma.counterparty.findUnique({ where: { id }, select: { id: true } });
  if (!cp) return Response.json({ ok: false, error: 'طرف مکاتبه پیدا نشد.' }, { status: 404 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') body = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  const data = {};
  if (has('name')) {
    const name = clampText(body.name, 200);
    if (!name) return Response.json({ ok: false, error: 'نام طرف مکاتبه را وارد کنید.' }, { status: 400 });
    data.name = name;
  }
  if (has('type')) data.type = TYPE_KEYS.has(body.type) ? body.type : 'organization';
  if (has('nationalId')) data.nationalId = clampText(body.nationalId, 20) || null;
  if (has('phone')) data.phone = clampText(body.phone, 40) || null;
  if (has('email')) data.email = clampText(body.email, 120) || null;
  if (has('address')) data.address = clampText(body.address, 500) || null;
  if (has('postalCode')) data.postalCode = clampText(body.postalCode, 20) || null;
  if (has('representative')) data.representative = clampText(body.representative, 160) || null;
  if (has('contactTitle')) data.contactTitle = clampText(body.contactTitle, 120) || null;
  if (has('notes')) data.notes = clampText(body.notes, 1000) || null;
  if (has('active')) data.active = body.active !== false;

  const updated = await prisma.counterparty.update({ where: { id }, data });
  await logAction(user, {
    action: 'letters.counterparty.update',
    targetType: 'counterparty',
    targetId: id,
    summary: `ویرایش طرف مکاتبه «${updated.name}»`,
  });
  return Response.json({ ok: true, item: cpRow(updated) });
}

// حذف طرف مکاتبه؛ اگر نامه‌ای به آن وصل باشد فقط غیرفعال‌سازی پیشنهاد می‌شود.
export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'حذف طرف مکاتبه فقط برای مدیر کامل است.' }, { status: 403 });
  }
  const { id } = await params;
  const cp = await prisma.counterparty.findUnique({
    where: { id },
    select: { id: true, name: true, _count: { select: { letters: true } } },
  });
  if (!cp) return Response.json({ ok: false, error: 'طرف مکاتبه پیدا نشد.' }, { status: 404 });
  if (cp._count.letters > 0) {
    return Response.json(
      { ok: false, error: 'این طرف مکاتبه در نامه‌ها استفاده شده است؛ به‌جای حذف، آن را غیرفعال کنید.' },
      { status: 409 },
    );
  }
  await prisma.counterparty.delete({ where: { id } });
  await logAction(user, {
    action: 'letters.counterparty.delete',
    targetType: 'counterparty',
    targetId: id,
    summary: `حذف طرف مکاتبه «${cp.name}»`,
  });
  return Response.json({ ok: true });
}
