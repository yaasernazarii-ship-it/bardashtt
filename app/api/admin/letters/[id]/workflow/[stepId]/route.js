import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  clampText,
  canActFor,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { WORKFLOW_ACTION_LABEL, WORKFLOW_STATUS_LABEL, STATUS_LABEL } from '@/lib/letters';

export const runtime = 'nodejs';

// اقدام روی مرحلهٔ فعال گردش کار: done | rejected | skipped
// یا ویرایش سادهٔ مرحله (عنوان/توضیح) توسط سازنده/مدیر.
export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, stepId } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const step = await prisma.letterWorkflowStep.findUnique({
    where: { id: stepId },
    include: { letter: { select: { id: true, subject: true, status: true, createdById: true } } },
  });
  if (!step || step.letterId !== id) return Response.json({ ok: false, error: 'مرحله پیدا نشد.' }, { status: 404 });
  if (['archived', 'canceled'].includes(step.letter.status)) {
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل تغییر نیست.' }, { status: 400 });
  }

  const manager = isFullManager(user);
  const actor = canActFor(user, { userId: step.userId, unitId: step.unitId });
  const creator = step.letter.createdById === user.id;
  const next = body?.status ? String(body.status).trim() : null;
  const data = {};

  if (next) {
    if (!['done', 'rejected', 'skipped'].includes(next)) {
      return Response.json({ ok: false, error: 'وضعیت مرحله نامعتبر است.' }, { status: 400 });
    }
    if (step.status !== 'active' && !manager) {
      return Response.json({ ok: false, error: 'فقط مرحلهٔ فعال قابل اقدام است.' }, { status: 400 });
    }
    if (!actor && !manager) {
      return Response.json({ ok: false, error: 'فقط مسئول این مرحله می‌تواند آن را به‌روزرسانی کند.' }, { status: 403 });
    }
    data.status = next;
    data.actedAt = new Date();
    if (Object.prototype.hasOwnProperty.call(body, 'comment')) {
      data.comment = clampText(body.comment, 500) || null;
    }
  } else {
    if (!manager && !creator) {
      return Response.json({ ok: false, error: 'ویرایش مرحله فقط برای سازندهٔ نامه یا مدیر کامل است.' }, { status: 403 });
    }
    if (Object.prototype.hasOwnProperty.call(body, 'comment')) data.comment = clampText(body.comment, 500) || null;
    if (Object.prototype.hasOwnProperty.call(body, 'title')) data.title = clampText(body.title, 200) || null;
    if (Object.keys(data).length === 0) return Response.json({ ok: false, error: 'تغییری ارسال نشده است.' }, { status: 400 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.letterWorkflowStep.update({ where: { id: stepId }, data });

    // اگر مرحله فعال بسته شد، مرحلهٔ در انتظارِ بعدی فعال می‌شود.
    if (next && ['done', 'rejected', 'skipped'].includes(next)) {
      const nextStep = await tx.letterWorkflowStep.findFirst({
        where: { letterId: id, status: 'pending', order: { gt: step.order } },
        orderBy: { order: 'asc' },
      });
      if (nextStep) {
        await tx.letterWorkflowStep.update({ where: { id: nextStep.id }, data: { status: 'active', activatedAt: new Date() } });
        if (nextStep.userId && nextStep.userId !== user.id) {
          await notifyLetterUsers([nextStep.userId], {
            title: `مرحلهٔ جدید گردش کار: ${step.letter.subject}`,
            body: nextStep.title || WORKFLOW_ACTION_LABEL[nextStep.action] || '',
            href: `/dashboard/admin/letters/${id}`,
            smsPrefix: `letter-wf:${nextStep.id}`,
          });
        }
      }
    }

    const label = WORKFLOW_STATUS_LABEL[next] || (data.title ? 'ویرایش' : 'به‌روزرسانی');
    await addLetterEvent(tx, {
      letterId: id,
      type: 'workflow',
      message: `مرحلهٔ «${step.title || WORKFLOW_ACTION_LABEL[step.action] || 'گردش کار'}» — ${label}${data.comment ? ` — ${data.comment.slice(0, 200)}` : ''}`,
      user,
      meta: { stepId, status: next || undefined },
    });

    // اگر مرحلهٔ امضا در گردش کار «انجام شد» و نامه در انتظار امضاست، وضعیت را امضاشده نمی‌کنیم؛
    // امضا از مسیر امضاکنندگان ثبت می‌شود. فقط در رد شدن، نامه به «در جریان» برمی‌گردد.
    if (next === 'rejected' && step.letter.status === 'pending_signature') {
      await tx.letter.update({ where: { id }, data: { status: 'in_progress' } });
      await addLetterEvent(tx, {
        letterId: id,
        type: 'status',
        message: `وضعیت نامه از «${STATUS_LABEL.pending_signature}» به «${STATUS_LABEL.in_progress}» تغییر کرد.`,
        user,
      });
    } else {
      await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
    }
    return row;
  });

  await logAction(user, { action: 'letters.workflow.update', targetType: 'letter', targetId: id, summary: `به‌روزرسانی مرحلهٔ گردش کار نامه «${step.letter.subject}»` });
  return Response.json({ ok: true, step: updated });
}

export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, stepId } = await params;

  const step = await prisma.letterWorkflowStep.findUnique({
    where: { id: stepId },
    include: { letter: { select: { id: true, subject: true, createdById: true, status: true } } },
  });
  if (!step || step.letterId !== id) return Response.json({ ok: false, error: 'مرحله پیدا نشد.' }, { status: 404 });

  const manager = isFullManager(user);
  if (!manager && step.letter.createdById !== user.id) {
    return Response.json({ ok: false, error: 'حذف مرحله فقط برای سازندهٔ نامه یا مدیر کامل است.' }, { status: 403 });
  }
  if (['archived', 'canceled'].includes(step.letter.status) && !manager) {
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل تغییر نیست.' }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.letterWorkflowStep.delete({ where: { id: stepId } });
    // اگر مرحلهٔ فعال حذف شد، مرحلهٔ در انتظار بعدی فعال شود.
    if (step.status === 'active') {
      const nextStep = await tx.letterWorkflowStep.findFirst({
        where: { letterId: id, status: 'pending' },
        orderBy: { order: 'asc' },
      });
      if (nextStep) {
        await tx.letterWorkflowStep.update({ where: { id: nextStep.id }, data: { status: 'active', activatedAt: new Date() } });
      }
    }
    await addLetterEvent(tx, {
      letterId: id,
      type: 'workflow',
      message: `مرحلهٔ «${step.title || WORKFLOW_ACTION_LABEL[step.action] || 'گردش کار'}» حذف شد.`,
      user,
    });
  });

  await logAction(user, { action: 'letters.workflow.delete', targetType: 'letter', targetId: id, summary: `حذف مرحلهٔ گردش کار نامه «${step.letter.subject}»` });
  return Response.json({ ok: true });
}
