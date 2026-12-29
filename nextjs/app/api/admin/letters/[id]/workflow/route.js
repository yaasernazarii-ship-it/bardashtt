import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  cleanWorkflow,
  clampText,
  canActFor,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { WORKFLOW_ACTION_LABEL, WORKFLOW_STATUS_LABEL, STATUS_LABEL } from '@/lib/letters';

export const runtime = 'nodejs';

// افزودن مرحله به گردش کار نامه (در انتهای زنجیره).
export async function POST(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const letter = await prisma.letter.findUnique({ where: { id }, select: { id: true, subject: true, status: true } });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });
  if (['archived', 'canceled'].includes(letter.status)) {
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل تغییر گردش کار نیست.' }, { status: 400 });
  }

  const cleaned = cleanWorkflow([body]);
  const step = cleaned[0];
  if (!step) return Response.json({ ok: false, error: 'اطلاعات مرحله ناقص است.' }, { status: 400 });

  const [u, unit] = await Promise.all([
    step.userId ? prisma.user.findUnique({ where: { id: step.userId }, select: { id: true, displayName: true, username: true, phone: true, staffTitle: true } }) : null,
    step.unitId ? prisma.orgUnit.findUnique({ where: { id: step.unitId }, select: { id: true, name: true } }) : null,
  ]);
  if (step.userId && !u) return Response.json({ ok: false, error: 'کارمند مرحله پیدا نشد.' }, { status: 400 });
  if (step.unitId && !unit) return Response.json({ ok: false, error: 'واحد مرحله پیدا نشد.' }, { status: 400 });

  const last = await prisma.letterWorkflowStep.findFirst({ where: { letterId: id }, orderBy: { order: 'desc' }, select: { order: true } });
  const order = (last?.order ?? -1) + 1;
  const anyActive = await prisma.letterWorkflowStep.count({ where: { letterId: id, status: 'active' } });

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.letterWorkflowStep.create({
      data: {
        letterId: id,
        title: step.title || `${WORKFLOW_ACTION_LABEL[step.action] || 'بررسی'} — ${unit?.name || u?.displayName || u?.username || ''}`.slice(0, 200),
        action: step.action,
        userId: u?.id || null,
        userName: u ? (u.displayName || u.username || u.phone || '') : null,
        unitId: unit?.id || null,
        comment: step.comment,
        order,
        status: anyActive ? 'pending' : 'active',
        activatedAt: anyActive ? null : new Date(),
      },
    });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'workflow',
      message: `مرحلهٔ گردش کار «${row.title}» افزوده شد.`,
      user,
    });
    await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
    return row;
  });

  await logAction(user, { action: 'letters.workflow.add', targetType: 'letter', targetId: id, summary: `افزودن مرحلهٔ گردش کار به نامه «${letter.subject}»` });
  if (created.userId && created.userId !== user.id) {
    await notifyLetterUsers([created.userId], {
      title: `مرحلهٔ جدید گردش کار: ${letter.subject}`,
      body: created.title || '',
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-wf:${created.id}`,
    });
  }
  return Response.json({ ok: true, step: created }, { status: 201 });
}
