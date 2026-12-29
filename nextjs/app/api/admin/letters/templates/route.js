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
    createdAt: t.createdAt,
  };
}

// فهرست قالب‌های نامه برای انتخابگر و صفحهٔ تنظیمات
export async function GET(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const activeOnly = searchParams.get('active') === '1';
  const kind = searchParams.get('kind');

  const where = {};
  if (activeOnly) where.active = true;
  if (kind && KIND_KEYS.has(kind)) where.kind = kind;

  const rows = await prisma.letterTemplate.findMany({
    where,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    take: 300,
  });
  return Response.json({ ok: true, items: rows.map(templateRow), canManage: isFullManager(g.user) });
}

// ایجاد قالب نامه؛ فقط مدیر کامل
export async function POST(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  if (!isFullManager(user)) {
    return Response.json({ ok: false, error: 'تغییر قالب‌های نامه فقط برای مدیر کامل است.' }, { status: 403 });
  }

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') body = {};

  const name = clampText(body.name, 160);
  if (!name) return Response.json({ ok: false, error: 'نام قالب را وارد کنید.' }, { status: 400 });

  const created = await prisma.letterTemplate.create({
    data: {
      name,
      kind: KIND_KEYS.has(body.kind) ? body.kind : 'outgoing',
      docType: DOC_TYPE_KEYS.has(body.docType) ? body.docType : 'letter',
      subject: clampText(body.subject, 400) || null,
      body: clampText(body.body, 20000) || '',
      letterhead: clampText(body.letterhead, 2000) || null,
      signerTitle: clampText(body.signerTitle, 160) || null,
      variables: splitTags(body.variables).slice(0, 40).map((v) => v.replace(/[{}]/g, '').slice(0, 60)),
      active: body.active !== false,
      sortOrder: intOrNull(body.sortOrder) ?? 0,
      createdById: user.id,
    },
  });

  await logAction(user, {
    action: 'letters.template.create',
    targetType: 'letterTemplate',
    targetId: created.id,
    summary: `ایجاد قالب نامه «${name}»`,
  });

  return Response.json({ ok: true, item: templateRow(created) }, { status: 201 });
}
