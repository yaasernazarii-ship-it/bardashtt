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
    members: (u.members || []).map((m) => ({ id: m.id, userId: m.userId, role: m.role, userName: m.userName || '' })),
  };
}

// ویرایش واحد سازمانی و اعضا؛ فقط مدیر کامل
export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'تغییر واحدهای سازمانی فقط برای مدیر کامل است.' }, { status: 403 });
  }
  const { id } = await params;
  const unit = await prisma.orgUnit.findUnique({ where: { id }, select: { id: true, code: true, parentId: true } });
  if (!unit) return Response.json({ ok: false, error: 'واحد سازمانی پیدا نشد.' }, { status: 404 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') body = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  const data = {};
  if (has('name')) {
    const name = clampText(body.name, 160);
    if (!name) return Response.json({ ok: false, error: 'نام واحد را وارد کنید.' }, { status: 400 });
    data.name = name;
  }
  if (has('code')) {
    const code = clampText(body.code, 12).toUpperCase();
    if (code && !SAFE_CODE.test(code)) {
      return Response.json({ ok: false, error: 'کد واحد فقط حرف، رقم یا خط تیره (حداکثر ۱۲ نویسه) باشد.' }, { status: 400 });
    }
    if (code && code !== unit.code) {
      const dup = await prisma.orgUnit.findFirst({ where: { code, NOT: { id } }, select: { id: true } });
      if (dup) return Response.json({ ok: false, error: 'این کد واحد قبلاً ثبت شده است.' }, { status: 409 });
    }
    data.code = code || null;
  }
  if (has('description')) data.description = clampText(body.description, 600) || null;
  if (has('parentId')) {
    let parentId = clampText(body.parentId, 60) || null;
    if (parentId === id) return Response.json({ ok: false, error: 'واحد نمی‌تواند والد خودش باشد.' }, { status: 400 });
    if (parentId) {
      const parent = await prisma.orgUnit.findUnique({ where: { id: parentId }, select: { id: true } });
      if (!parent) parentId = null;
    }
    // جلوگیری از حلقه در چارت: والد نمی‌تواند از فرزندان این واحد باشد.
    if (parentId) {
      let cursor = parentId;
      for (let depth = 0; cursor && depth < 50; depth += 1) {
        const row = await prisma.orgUnit.findUnique({ where: { id: cursor }, select: { parentId: true } });
        if (!row) break;
        if (row.parentId === id) {
          return Response.json({ ok: false, error: 'این انتخاب چارت سازمانی را دوری می‌کند.' }, { status: 400 });
        }
        cursor = row.parentId;
      }
    }
    data.parentId = parentId;
  }
  if (has('headUserId')) {
    const headUserId = clampText(body.headUserId, 60) || null;
    let headName = null;
    if (headUserId) {
      const head = await prisma.user.findUnique({
        where: { id: headUserId },
        select: { displayName: true, username: true, phone: true },
      });
      if (head) headName = head.displayName || head.username || head.phone || '';
    }
    data.headUserId = headUserId && headName ? headUserId : null;
    data.headName = headName;
  }
  if (has('phone')) data.phone = clampText(body.phone, 40) || null;
  if (has('email')) data.email = clampText(body.email, 120) || null;
  if (has('isSecretariat')) data.isSecretariat = body.isSecretariat === true;
  if (has('active')) data.active = body.active !== false;
  if (has('sortOrder')) data.sortOrder = intOrNull(body.sortOrder) ?? 0;

  let memberRows = null;
  if (has('members') && Array.isArray(body.members)) {
    const clean = [];
    const seen = new Set();
    for (const m of body.members.slice(0, 200)) {
      const userId = clampText(m?.userId, 60);
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      clean.push({ userId, role: UNIT_ROLE_KEYS.has(m?.role) ? m.role : 'member' });
    }
    const validUsers = clean.length
      ? await prisma.user.findMany({ where: { id: { in: clean.map((m) => m.userId) } }, select: { id: true } })
      : [];
    const validSet = new Set(validUsers.map((u) => u.id));
    memberRows = clean.filter((m) => validSet.has(m.userId));
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.orgUnit.update({ where: { id }, data });
    if (memberRows) {
      await tx.orgUnitMember.deleteMany({ where: { unitId: id } });
      if (memberRows.length) {
        await tx.orgUnitMember.createMany({
          data: memberRows.map((m) => ({ unitId: id, userId: m.userId, role: m.role })),
        });
      }
    }
    return tx.orgUnit.findUnique({
      where: { id },
      include: { members: { orderBy: { createdAt: 'asc' } } },
    });
  });

  const memberIds = (updated.members || []).map((m) => m.userId);
  const memberUsers = memberIds.length
    ? await prisma.user.findMany({
        where: { id: { in: memberIds } },
        select: { id: true, displayName: true, username: true, phone: true },
      })
    : [];
  const nameMap = new Map(memberUsers.map((u) => [u.id, u.displayName || u.username || u.phone || '']));

  await logAction(user, {
    action: 'letters.unit.update',
    targetType: 'orgUnit',
    targetId: id,
    summary: `ویرایش واحد سازمانی «${updated.name}»`,
  });

  return Response.json({
    ok: true,
    item: unitRow({ ...updated, members: updated.members.map((m) => ({ ...m, userName: nameMap.get(m.userId) || '' })) }),
  });
}

// حذف واحد سازمانی؛ فقط مدیر کامل. اگر نامه‌ای به آن ارجاع دارد، پیشنهاد غیرفعال‌سازی می‌دهیم.
export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'حذف واحد سازمانی فقط برای مدیر کامل است.' }, { status: 403 });
  }
  const { id } = await params;
  const unit = await prisma.orgUnit.findUnique({
    where: { id },
    select: {
      id: true, name: true,
      _count: { select: { sourceLetters: true, targetLetters: true, referrals: true, recipients: true, workflowSteps: true, children: true } },
    },
  });
  if (!unit) return Response.json({ ok: false, error: 'واحد سازمانی پیدا نشد.' }, { status: 404 });

  const used = unit._count.sourceLetters + unit._count.targetLetters + unit._count.referrals + unit._count.recipients + unit._count.workflowSteps + unit._count.children;
  if (used > 0) {
    return Response.json(
      { ok: false, error: 'این واحد در نامه‌ها یا چارت استفاده شده است؛ به‌جای حذف، آن را غیرفعال کنید.' },
      { status: 409 },
    );
  }

  await prisma.orgUnit.delete({ where: { id } });
  await logAction(user, {
    action: 'letters.unit.delete',
    targetType: 'orgUnit',
    targetId: id,
    summary: `حذف واحد سازمانی «${unit.name}»`,
  });
  return Response.json({ ok: true });
}
