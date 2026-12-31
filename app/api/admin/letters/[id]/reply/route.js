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
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { STATUS_LABEL, tehranDateKey as todayKey } from '@/lib/letters';

export const runtime = 'nodejs';

// وضعیت‌هایی از نامهٔ اصلی که با ثبت پاسخ به «پاسخ داده‌شده» می‌روند.
const ANSWERABLE = ['registered', 'in_progress', 'signed', 'dispatched'];

// ساخت نامهٔ پاسخ به یک نامهٔ موجود:
// نوع پاسخ برعکس نامهٔ اصلی است (وارده ← صادره، صادره ← وارده، داخلی ← داخلی)،
// طرف مکاتبه و واحدهای مبدأ/مقصد جابه‌جا می‌شوند و نامهٔ اصلی «پاسخ داده‌شده» می‌شود.
export async function POST(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { body = {}; }
  if (!body || typeof body !== 'object') body = {};

  const original = await prisma.letter.findUnique({
    where: { id },
    select: {
      id: true, kind: true, docType: true, subject: true, status: true, priority: true,
      confidentiality: true, counterpartyId: true, sourceUnitId: true, targetUnitId: true,
      senderName: true, senderTitle: true, senderOrg: true,
      recipientName: true, recipientTitle: true, recipientOrg: true,
      createdById: true,
      recipients: { select: { kind: true, userId: true, unitId: true, userName: true } },
    },
  });
  if (!original) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });
  if (['archived', 'canceled'].includes(original.status)) {
    return Response.json({ ok: false, error: 'به نامهٔ بایگانی‌شده یا لغوشده نمی‌توان پاسخ ثبت کرد.' }, { status: 400 });
  }

  const replyKind = original.kind === 'incoming' ? 'outgoing' : original.kind === 'outgoing' ? 'incoming' : 'internal';
  const registerNow = body.register === true;

  // فیلدهای پایه از نامهٔ اصلی ارث می‌رسند و با ورودی کاربر بازنویسی می‌شوند.
  const merged = {
    kind: replyKind,
    docType: body.docType || original.docType || 'letter',
    subject: clampText(body.subject, 300) || `پاسخ: ${original.subject}`.slice(0, 300),
    body: String(body.body ?? '').slice(0, 30000),
    summary: body.summary,
    priority: body.priority || original.priority || 'normal',
    confidentiality: body.confidentiality || original.confidentiality || 'normal',
    letterDate: body.letterDate || todayKey(),
    counterpartyId: original.counterpartyId,
    sourceUnitId: original.targetUnitId,
    targetUnitId: original.sourceUnitId,
    senderName: original.recipientName,
    senderTitle: original.recipientTitle,
    senderOrg: original.recipientOrg,
    recipientName: original.senderName,
    recipientTitle: original.senderTitle,
    recipientOrg: original.senderOrg,
  };
  for (const key of ['letterNo', 'archiveNo', 'deliveryMethod', 'tags', 'pageCount', 'copies', 'dueDate', 'receivedDate', 'counterpartyId', 'sourceUnitId', 'targetUnitId', 'senderName', 'senderTitle', 'senderOrg', 'recipientName', 'recipientTitle', 'recipientOrg']) {
    if (Object.prototype.hasOwnProperty.call(body, key)) merged[key] = body[key];
  }

  const { data, error } = cleanLetterFields(merged);
  if (error) return Response.json({ ok: false, error }, { status: 400 });
  delete data.status; // پاسخ همیشه پیش‌نویس/ثبت‌شده شروع می‌شود، نه وضعیت دلخواه.

  // شناسه‌های بیرونی را بررسی می‌کنیم تا خطای کلید خارجی رخ ندهد.
  const [unitRows, cpRows] = await Promise.all([
    prisma.orgUnit.findMany({
      where: { id: { in: [data.sourceUnitId, data.targetUnitId].filter(Boolean) } },
      select: { id: true, name: true },
    }),
    prisma.counterparty.findMany({
      where: { id: { in: [data.counterpartyId].filter(Boolean) } },
      select: { id: true },
    }),
  ]);
  const unitIds = new Set(unitRows.map((u) => u.id));
  const cpIds = new Set(cpRows.map((c) => c.id));
  if (data.sourceUnitId && !unitIds.has(data.sourceUnitId)) data.sourceUnitId = null;
  if (data.targetUnitId && !unitIds.has(data.targetUnitId)) data.targetUnitId = null;
  if (data.counterpartyId && !cpIds.has(data.counterpartyId)) data.counterpartyId = null;

  const recipientsInput = cleanRecipients(body.recipients);
  const signersInput = cleanSigners(body.signatures);
  const workflowInput = cleanWorkflow(body.workflow);

  const [userRows] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: [...recipientsInput.map((r) => r.userId), ...signersInput.map((s) => s.userId), ...workflowInput.map((w) => w.userId)].filter(Boolean) } },
      select: { id: true, displayName: true, username: true, phone: true, staffTitle: true },
    }),
  ]);
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const nameOf = (u) => u?.displayName || u?.username || u?.phone || '';
  const unitNameOf = (uid) => unitRows.find((u) => u.id === uid)?.name || '';

  const recipients = recipientsInput
    .map((r) => ({
      kind: r.kind,
      userId: r.userId && userMap.has(r.userId) ? r.userId : null,
      unitId: r.unitId && unitIds.has(r.unitId) ? r.unitId : null,
      userName: r.userId ? (nameOf(userMap.get(r.userId)) || r.userName) : (unitNameOf(r.unitId) || r.userName),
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
        inReplyToId: original.id,
        createdById: user.id || null,
        createdByName: user.displayName || user.username || user.phone || '',
      },
    });

    if (recipients.length) {
      await tx.letterRecipient.createMany({ data: recipients.map((r) => ({ ...r, letterId: letter.id })) });
    }
    if (signers.length) {
      await tx.letterSignature.createMany({ data: signers.map((s) => ({ ...s, letterId: letter.id })) });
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
      message: `نامهٔ پاسخ «${letter.subject}» در پاسخ به نامه «${original.subject}» ایجاد شد.`,
      user,
      meta: { inReplyToId: original.id },
    });

    let finalLetter = letter;
    if (registerNow) {
      const nums = await registerLetterTx(tx, { letter, dateIso: letter.letterDate || todayKey(), user });
      finalLetter = {
        ...letter,
        status: 'registered',
        registerNo: nums.registerNo,
        indicatorNo: nums.indicatorNo,
        publicCode: nums.publicCode,
      };
    }

    // نامهٔ اصلی: ثبت رویداد پاسخ و تغییر وضعیت به «پاسخ داده‌شده».
    await addLetterEvent(tx, {
      letterId: original.id,
      type: 'reply',
      message: `پاسخ ثبت شد: «${letter.subject}»${finalLetter.registerNo ? ` (شماره ثبت ${finalLetter.registerNo})` : ''}.`,
      user,
      meta: { replyId: letter.id },
    });
    if (ANSWERABLE.includes(original.status)) {
      await tx.letter.update({ where: { id: original.id }, data: { status: 'answered', closedAt: new Date() } });
      await addLetterEvent(tx, {
        letterId: original.id,
        type: 'status',
        message: `وضعیت نامه از «${STATUS_LABEL[original.status] || original.status}» به «${STATUS_LABEL.answered}» تغییر کرد (پاسخ ثبت شد).`,
        user,
      });
    } else {
      await tx.letter.update({ where: { id: original.id }, data: { updatedAt: new Date() } });
    }

    return finalLetter;
  });

  const notifyIds = [
    ...recipients.filter((r) => r.kind !== 'bcc' && r.userId).map((r) => r.userId),
    ...signers.map((s) => s.userId),
    ...(workflow[0]?.userId ? [workflow[0].userId] : []),
    original.createdById,
  ].filter((uid) => uid && uid !== user.id);

  await notifyLetterUsers(notifyIds, {
    title: `پاسخ نامه: ${created.subject}`,
    body: original.subject,
    href: `/dashboard/admin/letters/${created.id}`,
    smsPrefix: `letter-reply:${created.id}`,
  });

  await logAction(user, {
    action: 'letters.reply',
    targetType: 'letter',
    targetId: created.id,
    summary: `ثبت پاسخ به نامه «${original.subject}»${registerNow ? ' و ثبت آن' : ''}`,
  });

  return Response.json(
    {
      ok: true,
      id: created.id,
      letter: {
        id: created.id,
        status: created.status,
        registerNo: created.registerNo || null,
        indicatorNo: created.indicatorNo || null,
        publicCode: created.publicCode || null,
      },
    },
    { status: 201 },
  );
}
