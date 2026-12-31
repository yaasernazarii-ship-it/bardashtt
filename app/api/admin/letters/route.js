import {
  lettersGuard,
  prisma,
  cleanLetterFields,
  cleanRecipients,
  cleanSigners,
  cleanWorkflow,
  registerLetterTx,
  addLetterEvent,
  notifyLetterUsers,
  clampText,
} from '@/lib/lettersServer';
import { logAction } from '@/lib/audit';
import { tehranDateKey as todayKey } from '@/lib/letters';

export const runtime = 'nodejs';

const PAGE_SIZE = 20;
const OPEN_REFERRAL = ['new', 'seen', 'in_progress'];

function mapLetterRow(row) {
  return {
    id: row.id,
    publicCode: row.publicCode,
    kind: row.kind,
    docType: row.docType,
    subject: row.subject,
    summary: row.summary,
    status: row.status,
    priority: row.priority,
    confidentiality: row.confidentiality,
    registerNo: row.registerNo,
    indicatorNo: row.indicatorNo,
    letterNo: row.letterNo,
    archiveNo: row.archiveNo,
    letterDate: row.letterDate,
    receivedDate: row.receivedDate,
    dueDate: row.dueDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdByName: row.createdByName,
    senderName: row.senderName,
    senderOrg: row.senderOrg,
    recipientName: row.recipientName,
    recipientOrg: row.recipientOrg,
    sourceUnit: row.sourceUnit || null,
    targetUnit: row.targetUnit || null,
    counterparty: row.counterparty || null,
    counts: {
      attachments: row._count?.attachments || 0,
      referrals: row._count?.referrals || 0,
      signatures: row._count?.signatures || 0,
      recipients: row._count?.recipients || 0,
      notes: row._count?.notes || 0,
    },
  };
}

export async function GET(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;

  const { searchParams } = new URL(request.url);
  const tab = String(searchParams.get('tab') || 'all');
  const q = clampText(searchParams.get('q'), 80);
  const status = String(searchParams.get('status') || '');
  const kind = String(searchParams.get('kind') || '');
  const docType = String(searchParams.get('docType') || '');
  const priority = String(searchParams.get('priority') || '');
  const unitId = String(searchParams.get('unitId') || '');
  const page = Math.min(Math.max(parseInt(searchParams.get('page') || '1', 10) || 1, 1), 2000);

  const where = {};
  if (tab === 'incoming' || tab === 'outgoing' || tab === 'internal') where.kind = tab;
  else if (tab === 'drafts') where.status = 'draft';
  else if (tab === 'archive') where.status = 'archived';
  else if (tab === 'pending') {
    where.OR = [
      { status: { in: ['registered', 'in_progress', 'pending_signature'] } },
      { signatures: { some: { status: 'pending' } } },
      { workflowSteps: { some: { status: { in: ['pending', 'active'] } } } },
    ];
  } else if (tab === 'assigned') {
    where.OR = [
      { recipients: { some: { userId: g.user.id } } },
      { referrals: { some: { toUserId: g.user.id, status: { in: OPEN_REFERRAL } } } },
      { signatures: { some: { userId: g.user.id, status: 'pending' } } },
      { workflowSteps: { some: { userId: g.user.id, status: { in: ['pending', 'active'] } } } },
    ];
  }
  if (status) where.status = status;
  if (kind && ['incoming', 'outgoing', 'internal'].includes(kind)) where.kind = kind;
  if (docType) where.docType = docType;
  if (priority) where.priority = priority;
  if (unitId) {
    where.AND = [...(where.AND || []), { OR: [{ sourceUnitId: unitId }, { targetUnitId: unitId }] }];
  }
  if (q) {
    const or = [
      { subject: { contains: q, mode: 'insensitive' } },
      { summary: { contains: q, mode: 'insensitive' } },
      { body: { contains: q, mode: 'insensitive' } },
      { letterNo: { contains: q, mode: 'insensitive' } },
      { registerNo: { contains: q, mode: 'insensitive' } },
      { indicatorNo: { contains: q, mode: 'insensitive' } },
      { archiveNo: { contains: q, mode: 'insensitive' } },
      { publicCode: { contains: q, mode: 'insensitive' } },
      { senderName: { contains: q, mode: 'insensitive' } },
      { senderOrg: { contains: q, mode: 'insensitive' } },
      { recipientName: { contains: q, mode: 'insensitive' } },
      { recipientOrg: { contains: q, mode: 'insensitive' } },
      { tags: { has: q } },
    ];
    where.AND = [...(where.AND || []), { OR: or }];
  }

  const today = todayKey();
  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const soonKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(soon);
  const me = g.user.id;

  const [rows, total, kindGroups, statusGroups, overdueRef, dueSoonRef, myReferrals, mySignatures, myWorkflow] = await Promise.all([
    prisma.letter.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, publicCode: true, kind: true, docType: true, subject: true, summary: true,
        status: true, priority: true, confidentiality: true, registerNo: true, indicatorNo: true,
        letterNo: true, archiveNo: true, letterDate: true, receivedDate: true, dueDate: true,
        createdAt: true, updatedAt: true, createdByName: true,
        senderName: true, senderOrg: true, recipientName: true, recipientOrg: true,
        sourceUnit: { select: { id: true, name: true } },
        targetUnit: { select: { id: true, name: true } },
        counterparty: { select: { id: true, name: true } },
        _count: { select: { attachments: true, referrals: true, signatures: true, recipients: true, notes: true } },
      },
    }),
    prisma.letter.count({ where }),
    prisma.letter.groupBy({ by: ['kind'], _count: { _all: true } }),
    prisma.letter.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.letterReferral.count({ where: { status: { in: OPEN_REFERRAL }, dueDate: { lt: today } } }),
    prisma.letterReferral.count({ where: { status: { in: OPEN_REFERRAL }, dueDate: { gte: today, lte: soonKey } } }),
    prisma.letterReferral.count({ where: { toUserId: me, status: { in: OPEN_REFERRAL } } }),
    prisma.letterSignature.count({ where: { userId: me, status: 'pending' } }),
    prisma.letterWorkflowStep.count({ where: { userId: me, status: { in: ['pending', 'active'] } } }),
  ]);

  const byKind = Object.fromEntries(kindGroups.map((r) => [r.kind, r._count._all]));
  const byStatus = Object.fromEntries(statusGroups.map((r) => [r.status, r._count._all]));
  const stats = {
    total: kindGroups.reduce((sum, r) => sum + r._count._all, 0),
    incoming: byKind.incoming || 0,
    outgoing: byKind.outgoing || 0,
    internal: byKind.internal || 0,
    drafts: byStatus.draft || 0,
    registered: byStatus.registered || 0,
    inProgress: byStatus.in_progress || 0,
    pendingSignature: byStatus.pending_signature || 0,
    archived: byStatus.archived || 0,
    overdueReferrals: overdueRef,
    dueSoonReferrals: dueSoonRef,
    myPending: myReferrals + mySignatures + myWorkflow,
  };

  return Response.json({
    ok: true,
    items: rows.map(mapLetterRow),
    total,
    page,
    pageSize: PAGE_SIZE,
    stats,
  });
}

export async function POST(request) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const { data, error } = cleanLetterFields(body);
  if (error) return Response.json({ ok: false, error }, { status: 400 });

  const recipientsInput = cleanRecipients(body.recipients);
  const signersInput = cleanSigners(body.signatures);
  const workflowInput = cleanWorkflow(body.workflow);
  const registerNow = body.register === true;

  // شناسه‌های بیرونی را پیش از نوشتن بررسی می‌کنیم تا خطای کلید خارجی رخ ندهد.
  const [unitRows, cpRows, userRows] = await Promise.all([
    prisma.orgUnit.findMany({
      where: { id: { in: [data.sourceUnitId, data.targetUnitId, ...recipientsInput.map((r) => r.unitId), ...workflowInput.map((w) => w.unitId)].filter(Boolean) } },
      select: { id: true, name: true, code: true },
    }),
    prisma.counterparty.findMany({
      where: { id: { in: [data.counterpartyId].filter(Boolean) } },
      select: { id: true },
    }),
    prisma.user.findMany({
      where: { id: { in: [...recipientsInput.map((r) => r.userId), ...signersInput.map((s) => s.userId), ...workflowInput.map((w) => w.userId)].filter(Boolean) } },
      select: { id: true, displayName: true, username: true, phone: true, staffTitle: true },
    }),
  ]);
  const unitIds = new Set(unitRows.map((u) => u.id));
  const cpIds = new Set(cpRows.map((c) => c.id));
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const nameOf = (u) => u?.displayName || u?.username || u?.phone || '';
  const unitNameOf = (id) => unitRows.find((u) => u.id === id)?.name || '';

  if (data.sourceUnitId && !unitIds.has(data.sourceUnitId)) data.sourceUnitId = null;
  if (data.targetUnitId && !unitIds.has(data.targetUnitId)) data.targetUnitId = null;
  if (data.counterpartyId && !cpIds.has(data.counterpartyId)) data.counterpartyId = null;
  if (data.inReplyToId) {
    const parent = await prisma.letter.findUnique({ where: { id: data.inReplyToId }, select: { id: true } });
    if (!parent) data.inReplyToId = null;
  }

  const recipients = recipientsInput
    .map((r) => ({
      kind: r.kind,
      userId: r.userId && userMap.has(r.userId) ? r.userId : null,
      unitId: r.unitId && unitIds.has(r.unitId) ? r.unitId : null,
      userName: r.userId
        ? (nameOf(userMap.get(r.userId)) || r.userName)
        : (unitNameOf(r.unitId) || r.userName),
    }))
    .filter((r) => r.userId || r.unitId);

  const signers = signersInput
    .filter((s) => userMap.has(s.userId))
    .map((s, i) => ({
      userId: s.userId,
      userName: nameOf(userMap.get(s.userId)) || s.userName,
      title: s.title || userMap.get(s.userId)?.staffTitle || null,
      role: s.role,
      order: i,
    }));

  const workflow = workflowInput
    .map((w, i) => ({
      title: w.title,
      action: w.action,
      userId: w.userId && userMap.has(w.userId) ? w.userId : null,
      userName: w.userId ? (nameOf(userMap.get(w.userId)) || w.userName) : w.userName,
      unitId: w.unitId && unitIds.has(w.unitId) ? w.unitId : null,
      comment: w.comment,
      order: i,
      status: 'pending',
    }))
    .filter((w) => w.userId || w.unitId || w.title);

  const created = await prisma.$transaction(async (tx) => {
    const letter = await tx.letter.create({
      data: {
        ...data,
        createdById: user.id || null,
        createdByName: user.displayName || user.username || user.phone || '',
      },
    });

    if (recipients.length) {
      await tx.letterRecipient.createMany({
        data: recipients.map((r) => ({ ...r, letterId: letter.id })),
      });
    }
    if (signers.length) {
      await tx.letterSignature.createMany({
        data: signers.map((s) => ({ ...s, letterId: letter.id })),
      });
    }
    if (workflow.length) {
      await tx.letterWorkflowStep.createMany({
        data: workflow.map((w, i) => ({
          ...w,
          letterId: letter.id,
          status: i === 0 ? 'active' : 'pending',
          activatedAt: i === 0 ? new Date() : null,
        })),
      });
    }

    await addLetterEvent(tx, {
      letterId: letter.id,
      type: 'created',
      message: `نامه «${letter.subject}» به‌صورت ${registerNow ? 'ثبت‌شده' : 'پیش‌نویس'} ایجاد شد.`,
      user,
    });

    let finalStatus = letter.status;
    let extra = {};
    if (registerNow) {
      const nums = await registerLetterTx(tx, { letter, dateIso: letter.letterDate || letter.receivedDate || todayKey(), user });
      finalStatus = 'registered';
      extra = {
        status: finalStatus,
        registerNo: nums.registerNo,
        indicatorNo: nums.indicatorNo,
        sequenceYear: nums.year,
        registerSeq: nums.registerSeq,
        publicCode: nums.publicCode,
        letterDate: nums.letterDate,
        receivedDate: nums.receivedDate,
      };
    } else if (letter.kind === 'incoming' && !letter.letterDate) {
      await tx.letter.update({ where: { id: letter.id }, data: { letterDate: todayKey() } });
    }

    return { ...letter, ...extra };
  });

  // اطلاع‌رسانی به گیرندگان «به/رونوشت»، امضاکنندگان و اولین مسئول گردش کار
  const notifyIds = [
    ...recipients.filter((r) => r.kind !== 'bcc' && r.userId).map((r) => r.userId),
    ...signers.map((s) => s.userId),
    ...(workflow[0]?.userId ? [workflow[0].userId] : []),
  ];
  await notifyLetterUsers(notifyIds, {
    title: `نامهٔ جدید: ${created.subject}`,
    body: `${created.registerNo ? `شماره ${created.registerNo}` : 'پیش‌نویس'} — ${created.indicatorNo || ''}`.trim(),
    href: `/dashboard/admin/letters/${created.id}`,
    smsPrefix: `letter-new:${created.id}`,
  });

  await logAction(user, {
    action: 'letters.create',
    targetType: 'letter',
    targetId: created.id,
    summary: `ایجاد نامه «${created.subject}»${registerNow ? ' و ثبت آن' : ''}`,
  });

  return Response.json({ ok: true, id: created.id, letter: { id: created.id, status: created.status, registerNo: created.registerNo, indicatorNo: created.indicatorNo, publicCode: created.publicCode } }, { status: 201 });
}
