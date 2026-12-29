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
    letterCount: c._count?.letters ?? undefined,
    createdAt: c.createdAt,
  };
}

// فهرست طرف‌های مکاتبه (سازمان‌ها، شرکت‌ها و اشخاص بیرون سازمان)
export async function GET(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const q = clampText(searchParams.get('q'), 80);
  const activeOnly = searchParams.get('active') === '1';

  const where = {};
  if (activeOnly) where.active = true;
  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { nationalId: { contains: q, mode: 'insensitive' } },
      { representative: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
    ];
  }

  const rows = await prisma.counterparty.findMany({
    where,
    orderBy: [{ name: 'asc' }],
    take: 500,
    include: { _count: { select: { letters: true } } },
  });

  return Response.json({ ok: true, items: rows.map(cpRow), canManage: isFullManager(g.user) });
}

// ایجاد طرف مکاتبه؛ فقط مدیر کامل
export async function POST(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'تغییر فهرست طرف‌های مکاتبه فقط برای مدیر کامل است.' }, { status: 403 });
  }

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') body = {};

  const name = clampText(body.name, 200);
  if (!name) return Response.json({ ok: false, error: 'نام طرف مکاتبه را وارد کنید.' }, { status: 400 });
  const type = TYPE_KEYS.has(body.type) ? body.type : 'organization';

  const created = await prisma.counterparty.create({
    data: {
      name,
      type,
      nationalId: clampText(body.nationalId, 20) || null,
      phone: clampText(body.phone, 40) || null,
      email: clampText(body.email, 120) || null,
      address: clampText(body.address, 500) || null,
      postalCode: clampText(body.postalCode, 20) || null,
      representative: clampText(body.representative, 160) || null,
      contactTitle: clampText(body.contactTitle, 120) || null,
      notes: clampText(body.notes, 1000) || null,
      active: body.active !== false,
    },
    include: { _count: { select: { letters: true } } },
  });

  await logAction(user, {
    action: 'letters.counterparty.create',
    targetType: 'counterparty',
    targetId: created.id,
    summary: `ایجاد طرف مکاتبه «${name}»`,
  });

  return Response.json({ ok: true, item: cpRow(created) }, { status: 201 });
}
