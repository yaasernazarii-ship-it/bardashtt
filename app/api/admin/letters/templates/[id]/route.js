import {
  lettersGuard,
  prisma,
  clampText,
  intOrNull,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { DOC_TYPES, splitTags } from '@/lib/letters';

export const runtime = 'nodejs';

const KIND_KEYS = new Set(['incoming', 'outgoing', 'internal']);
const DOC_TYPE_KEYS = new Set(DOC_TYPES.map((d) => d.key));

function templateRow(t) {
  return {
    id: t.id,
    name: t.name,
    kind: t.kind,
    docType: t.docType,
    subject: t.subject || '',
    body: t.body || '',
    letterhead: t.letterhead || '',
    signerTitle: t.signerTitle || '',
    variables: Array.isArray(t.variables) ? t.variables : [],
    active: t.active !== false,
    sortOrder: t.sortOrder || 0,
  };
}

// ویرایش قالب نامه؛ فقط مدیر کامل
export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'تغییر قالب‌های نامه فقط برای مدیر کامل است.' }, { status: 403 });
  }
  const { id } = await params;
  const tpl = await prisma.letterTemplate.findUnique({ where: { id }, select: { id: true } });
  if (!tpl) return Response.json({ ok: false, error: 'قالب نامه پیدا نشد.' }, { status: 404 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') body = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  const data = {};
  if (has('name')) {
    const name = clampText(body.name, 160);
    if (!name) return Response.json({ ok: false, error: 'نام قالب را وارد کنید.' }, { status: 400 });
    data.name = name;
  }
  if (has('kind')) data.kind = KIND_KEYS.has(body.kind) ? body.kind : 'outgoing';
  if (has('docType')) data.docType = DOC_TYPE_KEYS.has(body.docType) ? body.docType : 'letter';
  if (has('subject')) data.subject = clampText(body.subject, 400) || null;
  if (has('body')) data.body = clampText(body.body, 20000) || '';
  if (has('letterhead')) data.letterhead = clampText(body.letterhead, 2000) || null;
  if (has('signerTitle')) data.signerTitle = clampText(body.signerTitle, 160) || null;
  if (has('variables')) {
    data.variables = splitTags(body.variables).slice(0, 40).map((v) => v.replace(/[{}]/g, '').slice(0, 60));
  }
  if (has('active')) data.active = body.active !== false;
  if (has('sortOrder')) data.sortOrder = intOrNull(body.sortOrder) ?? 0;

  const updated = await prisma.letterTemplate.update({ where: { id }, data });
  await logAction(user, {
    action: 'letters.template.update',
    targetType: 'letterTemplate',
    targetId: id,
    summary: `ویرایش قالب نامه «${updated.name}»`,
  });
  return Response.json({ ok: true, item: templateRow(updated) });
}

// حذف قالب نامه؛ فقط مدیر کامل
export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'حذف قالب نامه فقط برای مدیر کامل است.' }, { status: 403 });
  }
  const { id } = await params;
  const tpl = await prisma.letterTemplate.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!tpl) return Response.json({ ok: false, error: 'قالب نامه پیدا نشد.' }, { status: 404 });
  await prisma.letterTemplate.delete({ where: { id } });
  await logAction(user, {
    action: 'letters.template.delete',
    targetType: 'letterTemplate',
    targetId: id,
    summary: `حذف قالب نامه «${tpl.name}»`,
  });
  return Response.json({ ok: true });
}
