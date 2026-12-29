import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  clampText,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { SIGN_ROLE_LABEL, SIGN_STATUS_LABEL, STATUS_LABEL } from '@/lib/letters';

export const runtime = 'nodejs';

// اقدام امضاکننده: sign | reject همراه با نظر.
export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, signatureId } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  const action = String(body?.action || '').trim();
  if (!['sign', 'reject'].includes(action)) {
    return Response.json({ ok: false, error: 'اقدام امضا نامعتبر است.' }, { status: 400 });
  }

  const signature = await prisma.letterSignature.findUnique({
    where: { id: signatureId },
    include: { letter: { select: { id: true, subject: true, status: true, createdById: true } } },
  });
  if (!signature || signature.letterId !== id) return Response.json({ ok: false, error: 'امضاکننده پیدا نشد.' }, { status: 404 });
  if (signature.status !== 'pending') {
    return Response.json({ ok: false, error: 'این ردیف امضا قبلاً تعیین تکلیف شده است.' }, { status: 400 });
  }
  const manager = isFullManager(user);
  if (signature.userId !== user.id && !manager) {
    return Response.json({ ok: false, error: 'فقط امضاکنندهٔ تعیین‌شده می‌تواند امضا یا رد کند.' }, { status: 403 });
  }
  if (['archived', 'canceled'].includes(signature.letter.status)) {
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل امضا نیست.' }, { status: 400 });
  }

  const comment = clampText(body?.comment, 500) || null;
  if (action === 'reject' && !comment) {
    return Response.json({ ok: false, error: 'برای رد کردن، دلیل را بنویسید.' }, { status: 400 });
  }

  const nextStatus = action === 'sign' ? 'signed' : 'rejected';
  const result = await prisma.$transaction(async (tx) => {
    await tx.letterSignature.update({
      where: { id: signatureId },
      data: { status: nextStatus, comment, signedAt: new Date() },
    });

    const all = await tx.letterSignature.findMany({ where: { letterId: id }, select: { status: true } });
    const pendingLeft = all.filter((s) => s.status === 'pending').length;
    const rejected = all.some((s) => s.status === 'rejected');
    const signedCount = all.filter((s) => s.status === 'signed').length;

    let newLetterStatus = null;
    if (action === 'reject') {
      if (signature.letter.status === 'pending_signature' || signature.letter.status === 'signed') {
        newLetterStatus = 'in_progress';
      }
    } else if (pendingLeft === 0 && !rejected && signature.letter.status === 'pending_signature') {
      newLetterStatus = 'signed';
    }

    await addLetterEvent(tx, {
      letterId: id,
      type: action === 'sign' ? 'signed' : 'signature',
      message: `${SIGN_ROLE_LABEL[signature.role] || 'امضا'} توسط ${signature.userName || user.displayName || user.username || ''} ${SIGN_STATUS_LABEL[nextStatus]}${comment ? ` — ${comment.slice(0, 200)}` : ''}`,
      user,
      meta: { signatureId, status: nextStatus },
    });

    if (newLetterStatus) {
      await tx.letter.update({
        where: { id },
        data: {
          status: newLetterStatus,
          ...(newLetterStatus === 'signed' ? {} : {}),
        },
      });
      await addLetterEvent(tx, {
        letterId: id,
        type: 'status',
        message: `وضعیت نامه از «${STATUS_LABEL[signature.letter.status]}» به «${STATUS_LABEL[newLetterStatus]}» تغییر کرد.`,
        user,
      });
    } else {
      await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
    }
    return { newLetterStatus, pendingLeft, signedCount };
  });

  await logAction(user, { action: `letters.signature.${action}`, targetType: 'letter', targetId: id, summary: `${action === 'sign' ? 'امضای' : 'رد'} نامه «${signature.letter.subject}»` });

  // اطلاع به سازندهٔ نامه و امضاکنندگان دیگر
  const notifyIds = [signature.letter.createdById].filter((uid) => uid && uid !== user.id);
  if (notifyIds.length) {
    await notifyLetterUsers(notifyIds, {
      title: action === 'sign' ? `نامه امضا شد: ${signature.letter.subject}` : `نامه رد شد: ${signature.letter.subject}`,
      body: comment || '',
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-sign-act:${signatureId}`,
    });
  }

  return Response.json({ ok: true, status: nextStatus, letterStatus: result.newLetterStatus || signature.letter.status });
}
