import {
  lettersGuard,
  prisma,
  clampText,
  intOrNull,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { LETTER_UNIT_ROLES } from '@/lib/letters';

export const runtime = 'nodejs';

const UNIT_ROLE_KEYS = new Set(LETTER_UNIT_ROLES.map((r) => r.key));
const SAFE_CODE = /^[A-Za-z0-9\u0600-\u06FF_-]{1,12}$/;

function unitRow(u) {
  return {
    id: u.id,
    name: u.name,
    code: u.code || '',
    description: u.description || '',
    parentId: u.parentId || null,
    headUserId: u.headUserId || null,
    headName: u.headName || '',
    phone: u.phone || '',
    email: u.email || '',
    isSecretariat: !!u.isSecretariat,
    active: u.active !== false,
    sortOrder: u.sortOrder || 0,
    createdAt: u.createdAt,
    members: (u.members || []).map((m) => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      userName: m.userName || '',
    })),
  };
}

// فهرست واحدهای سازمانی به‌همراه اعضا (برای انتخابگرها و صفحهٔ تنظیمات)
export async function GET() {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const units = await prisma.orgUnit.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { members: { orderBy: { createdAt: 'asc' } } },
  });
  const memberUserIds = [...new Set(units.flatMap((u) => u.members.map((m) => m.userId)))];
  const users = memberUserIds.length
    ? await prisma.user.findMany({
        where: { id: { in: memberUserIds } },
        select: { id: true, displayName: true, username: true, phone: true },
      })
    : [];
  const nameMap = new Map(users.map((u) => [u.id, u.displayName || u.username || u.phone || '']));
  const items = units.map((u) =>
    unitRow({ ...u, members: u.members.map((m) => ({ ...m, userName: nameMap.get(m.userId) || '' })) }),
  );

  return Response.json({ ok: true, items, canManage: isFullManager(g.user) });
}

// ایجاد واحد سازمانی همراه با اعضا؛ فقط مدیر کامل
export async function POST(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'تغییر واحدهای سازمانی فقط برای مدیر کامل است.' }, { status: 403 });
  }

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') body = {};

  const name = clampText(body.name, 160);
  if (!name) return Response.json({ ok: false, error: 'نام واحد را وارد کنید.' }, { status: 400 });

  const code = clampText(body.code, 12).toUpperCase();
  if (code && !SAFE_CODE.test(code)) {
    return Response.json({ ok: false, error: 'کد واحد فقط حرف، رقم یا خط تیره (حداکثر ۱۲ نویسه) باشد.' }, { status: 400 });
  }
  if (code) {
    const dup = await prisma.orgUnit.findFirst({ where: { code }, select: { id: true } });
    if (dup) return Response.json({ ok: false, error: 'این کد واحد قبلاً ثبت شده است.' }, { status: 409 });
  }

  let parentId = clampText(body.parentId, 60) || null;
  if (parentId) {
    const parent = await prisma.orgUnit.findUnique({ where: { id: parentId }, select: { id: true } });
    if (!parent) parentId = null;
  }

  const headUserId = clampText(body.headUserId, 60) || null;
  let headName = null;
  if (headUserId) {
    const head = await prisma.user.findUnique({
      where: { id: headUserId },
      select: { displayName: true, username: true, phone: true },
    });
    if (head) headName = head.displayName || head.username || head.phone || '';
  }

  const members = Array.isArray(body.members) ? body.members : [];
  const cleanMembers = [];
  const seen = new Set();
  for (const m of members.slice(0, 200)) {
    const userId = clampText(m?.userId, 60);
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    cleanMembers.push({ userId, role: UNIT_ROLE_KEYS.has(m?.role) ? m.role : 'member' });
  }
  const validUsers = cleanMembers.length
    ? await prisma.user.findMany({ where: { id: { in: cleanMembers.map((m) => m.userId) } }, select: { id: true } })
    : [];
  const validSet = new Set(validUsers.map((u) => u.id));
  const memberRows = cleanMembers.filter((m) => validSet.has(m.userId));

  const created = await prisma.$transaction(async (tx) => {
    const unit = await tx.orgUnit.create({
      data: {
        name,
        code: code || null,
        description: clampText(body.description, 600) || null,
        parentId,
        headUserId: headUserId && headName ? headUserId : null,
        headName,
        phone: clampText(body.phone, 40) || null,
        email: clampText(body.email, 120) || null,
        isSecretariat: body.isSecretariat === true,
        active: body.active !== false,
        sortOrder: intOrNull(body.sortOrder) ?? 0,
      },
    });
    if (memberRows.length) {
      await tx.orgUnitMember.createMany({
        data: memberRows.map((m) => ({ unitId: unit.id, userId: m.userId, role: m.role })),
      });
    }
    return unit;
  });

  await logAction(user, {
    action: 'letters.unit.create',
    targetType: 'orgUnit',
    targetId: created.id,
    summary: `ایجاد واحد سازمانی «${name}»`,
  });

  return Response.json(
    {
      ok: true,
      item: {
        id: created.id,
        name: created.name,
        code: created.code || '',
        description: created.description || '',
        parentId: created.parentId || null,
        headUserId: created.headUserId || null,
        headName: created.headName || '',
        phone: created.phone || '',
        email: created.email || '',
        isSecretariat: !!created.isSecretariat,
        active: created.active !== false,
        sortOrder: created.sortOrder || 0,
        members: [],
      },
    },
    { status: 201 },
  );
}
