import { unlink } from 'fs/promises';
import path from 'path';
import {
  lettersGuard,
  prisma,
  cleanLetterFields,
  cleanRecipients,
  addLetterEvent,
  clampText,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const { id } = await params;

  const letter = await prisma.letter.findUnique({
    where: { id },
    include: {
      sourceUnit: { select: { id: true, name: true, code: true } },
      targetUnit: { select: { id: true, name: true, code: true } },
      counterparty: true,
      attachments: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, originalName: true, mime: true, size: true, uploadedByName: true, createdAt: true },
      },
      recipients: { orderBy: { createdAt: 'asc' }, include: { unit: { select: { id: true, name: true } } } },
      signatures: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] },
      workflowSteps: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }], include: { unit: { select: { id: true, name: true } } } },
      referrals: {
        orderBy: { createdAt: 'desc' },
        include: { toUnit: { select: { id: true, name: true } } },
      },
      followups: { orderBy: [{ done: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }] },
      notes: { orderBy: { createdAt: 'desc' } },
      events: { orderBy: { createdAt: 'desc' }, take: 150 },
      inReplyTo: { select: { id: true, subject: true, registerNo: true, indicatorNo: true, kind: true } },
      replies: { select: { id: true, subject: true, registerNo: true, indicatorNo: true, kind: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });

  const myPendingSignature = letter.signatures.some((s) => s.userId === g.user.id && s.status === 'pending');
  const myActiveWorkflow = letter.workflowSteps.some((s) => s.userId === g.user.id && s.status === 'active');
  const myOpenReferral = letter.referrals.some((r) => r.toUserId === g.user.id && ['new', 'seen', 'in_progress'].includes(r.status));

  return Response.json({
    ok: true,
    letter,
    viewer: {
      id: g.user.id,
      isFullManager: isFullManager(g.user),
      myPendingSignature,
      myActiveWorkflow,
      myOpenReferral,
    },
  });
}

async function resolveRefs(body) {
  const out = { ...body };
  const [unitRows, cpRows] = await Promise.all([
    prisma.orgUnit.findMany({
      where: { id: { in: [out.sourceUnitId, out.targetUnitId].filter(Boolean) } },
      select: { id: true },
    }),
    prisma.counterparty.findMany({
      where: { id: { in: [out.counterpartyId].filter(Boolean) } },
      select: { id: true },
    }),
  ]);
  const unitIds = new Set(unitRows.map((u) => u.id));
  const cpIds = new Set(cpRows.map((c) => c.id));
  if (out.sourceUnitId && !unitIds.has(out.sourceUnitId)) out.sourceUnitId = null;
  if (out.targetUnitId && !unitIds.has(out.targetUnitId)) out.targetUnitId = null;
  if (out.counterpartyId && !cpIds.has(out.counterpartyId)) out.counterpartyId = null;
  if (out.inReplyToId) {
    const parent = await prisma.letter.findUnique({ where: { id: out.inReplyToId }, select: { id: true } });
    if (!parent || out.inReplyToId === out.id) out.inReplyToId = null;
  }
  return out;
}

export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  const existing = await prisma.letter.findUnique({ where: { id }, select: { id: true, subject: true, status: true } });
  if (!existing) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });

  // وضعیت فقط از مسیر اختصاصی /status تغییر می‌کند تا رویداد و تاریخ‌ها ثبت شوند.
  const { status: _ignoredStatus, registerNo: _a, indicatorNo: _b, ...rest } = body;
  const { data, error } = cleanLetterFields(rest, { partial: true });
  if (error) return Response.json({ ok: false, error }, { status: 400 });
  if (data.inReplyToId === id) delete data.inReplyToId;

  const resolved = await resolveRefs({ ...data, id });
  const fieldData = {};
  for (const key of Object.keys(data)) fieldData[key] = resolved[key];

  const hasRecipients = Object.prototype.hasOwnProperty.call(body, 'recipients');
  let recipientsInput = null;
  if (hasRecipients) {
    recipientsInput = cleanRecipients(body.recipients);
    if (recipientsInput.length) {
      const [unitRows, userRows] = await Promise.all([
        prisma.orgUnit.findMany({ where: { id: { in: recipientsInput.map((r) => r.unitId).filter(Boolean) } }, select: { id: true, name: true } }),
        prisma.user.findMany({ where: { id: { in: recipientsInput.map((r) => r.userId).filter(Boolean) } }, select: { id: true, displayName: true, username: true, phone: true } }),
      ]);
      const unitMap = new Map(unitRows.map((u) => [u.id, u.name]));
      const userMap = new Map(userRows.map((u) => [u.id, u.displayName || u.username || u.phone || '']));
      recipientsInput = recipientsInput
        .map((r) => ({
          kind: r.kind,
          userId: r.userId && userMap.has(r.userId) ? r.userId : null,
          unitId: r.unitId && unitMap.has(r.unitId) ? r.unitId : null,
          userName: r.userId ? (userMap.get(r.userId) || r.userName) : (unitMap.get(r.unitId) || r.userName),
        }))
        .filter((r) => r.userId || r.unitId);
    }
  }

  await prisma.$transaction(async (tx) => {
    if (Object.keys(fieldData).length) {
      await tx.letter.update({ where: { id }, data: fieldData });
    }
    if (hasRecipients) {
      await tx.letterRecipient.deleteMany({ where: { letterId: id } });
      if (recipientsInput?.length) {
        await tx.letterRecipient.createMany({ data: recipientsInput.map((r) => ({ ...r, letterId: id })) });
      }
    }
    await addLetterEvent(tx, {
      letterId: id,
      type: 'updated',
      message: `اطلاعات نامه ویرایش شد.${Object.keys(fieldData).length ? ` (${Object.keys(fieldData).slice(0, 6).join('، ')})` : ''}`,
      user,
    });
  });

  await logAction(user, { action: 'letters.update', targetType: 'letter', targetId: id, summary: `ویرایش نامه «${fieldData.subject || existing.subject}»` });

  return Response.json({ ok: true });
}

export async function DELETE(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  const letter = await prisma.letter.findUnique({
    where: { id },
    select: { id: true, subject: true, status: true, attachments: { select: { storedName: true } } },
  });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });

  if (!['draft', 'canceled'].includes(letter.status) && !isFullManager(user)) {
    return Response.json({ ok: false, error: 'فقط پیش‌نویس یا نامهٔ لغوشده قابل حذف است. برای بایگانی از تغییر وضعیت استفاده کنید.' }, { status: 400 });
  }

  await prisma.letter.delete({ where: { id } });

  // فایل‌های پیوست این نامه هم از دیسک پاک می‌شوند (خطا مانع حذف رکورد نمی‌شود).
  const dir = path.join(process.cwd(), 'uploads', 'letters');
  await Promise.all(letter.attachments.map((a) => unlink(path.join(dir, a.storedName)).catch(() => {})));

  await logAction(user, { action: 'letters.delete', targetType: 'letter', targetId: id, summary: `حذف نامه «${letter.subject}»` });

  return Response.json({ ok: true });
}
