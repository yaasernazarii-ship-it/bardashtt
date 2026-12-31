import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  clampText,
  isDateKey,
  canActFor,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { REFERRAL_STATUSES, REFERRAL_STATUS_LABEL } from '@/lib/letters';

export const runtime = 'nodejs';

const REF_STATUS_KEYS = new Set(REFERRAL_STATUSES.map((r) => r.key));
const OPEN = ['new', 'seen', 'in_progress'];

export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, referralId } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const referral = await prisma.letterReferral.findUnique({
    where: { id: referralId },
    include: { letter: { select: { id: true, subject: true, status: true, createdById: true } } },
  });
  if (!referral || referral.letterId !== id) return Response.json({ ok: false, error: 'ارجاع پیدا نشد.' }, { status: 404 });

  const manager = isFullManager(user);
  const isRecipient = canActFor(user, { userId: referral.toUserId, unitId: referral.toUnitId });
  const isSender = referral.fromUserId === user.id || referral.letter.createdById === user.id;

  const next = body?.status ? String(body.status).trim() : null;
  const data = {};

  if (next) {
    if (!REF_STATUS_KEYS.has(next)) return Response.json({ ok: false, error: 'وضعیت ارجاع نامعتبر است.' }, { status: 400 });
    if (!isRecipient && !manager && !(isSender && ['canceled'].includes(next))) {
      return Response.json({ ok: false, error: 'فقط مسئول ارجاع می‌تواند وضعیت آن را تغییر دهد.' }, { status: 403 });
    }
    // برگشت‌دادن/لغو/پایان از سمت مسئول ارجاع یا مدیر کامل
    if (['returned', 'canceled'].includes(next) && !isRecipient && !manager && !isSender) {
      return Response.json({ ok: false, error: 'اجازهٔ این اقدام را ندارید.' }, { status: 403 });
    }
    data.status = next;
    if (next === 'seen' && !referral.seenAt) data.seenAt = new Date();
    if (next === 'done') data.doneAt = new Date();
    if (['new', 'seen', 'in_progress'].includes(next)) data.doneAt = null;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'result')) {
    if (!isRecipient && !manager) return Response.json({ ok: false, error: 'ثبت نتیجه فقط برای مسئول ارجاع است.' }, { status: 403 });
    data.result = clampText(body.result, 2000) || null;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'dueDate')) {
    const v = String(body.dueDate || '').trim();
    if (v && !isDateKey(v)) return Response.json({ ok: false, error: 'قالب مهلت نامعتبر است.' }, { status: 400 });
    data.dueDate = v || null;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'note') && (manager || isSender)) {
    data.note = clampText(body.note, 1000);
  }
  if (Object.keys(data).length === 0) return Response.json({ ok: false, error: 'تغییری ارسال نشده است.' }, { status: 400 });

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.letterReferral.update({ where: { id: referralId }, data });
    const statusText = data.status ? ` — وضعیت: ${REFERRAL_STATUS_LABEL[data.status] || data.status}` : '';
    const resultText = data.result ? ` — نتیجه: ${data.result.slice(0, 200)}` : '';
    await addLetterEvent(tx, {
      letterId: id,
      type: data.status === 'done' || data.status === 'returned' ? 'referral_done' : 'referred',
      message: `ارجاع به ${referral.toUserName || 'واحد مقصد'} به‌روزرسانی شد${statusText}${resultText}`,
      user,
      meta: { referralId },
    });
    // اگر همهٔ ارجاع‌های باز بسته شدند و نامه در جریان است، وضعیت را تغییر نمی‌دهیم؛
    // فقط زمان به‌روزرسانی نامه ثبت می‌شود تا در فهرست بالا بیاید.
    await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
    return row;
  });

  await logAction(user, { action: 'letters.referral.update', targetType: 'letter', targetId: id, summary: `به‌روزرسانی ارجاع نامه «${referral.letter.subject}»` });

  if (data.status && ['done', 'returned'].includes(data.status) && referral.fromUserId && referral.fromUserId !== user.id) {
    await notifyLetterUsers([referral.fromUserId], {
      title: `پاسخ ارجاع نامه: ${referral.letter.subject}`,
      body: `${REFERRAL_STATUS_LABEL[data.status]}${data.result ? ` — ${data.result.slice(0, 120)}` : ''}`,
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-ref-done:${referralId}`,
    });
  }

  return Response.json({ ok: true, referral: updated });
}

export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, referralId } = await params;

  const referral = await prisma.letterReferral.findUnique({
    where: { id: referralId },
    include: { letter: { select: { id: true, subject: true, createdById: true, status: true } } },
  });
  if (!referral || referral.letterId !== id) return Response.json({ ok: false, error: 'ارجاع پیدا نشد.' }, { status: 404 });

  const manager = isFullManager(user);
  const canDelete = manager || referral.fromUserId === user.id || referral.letter.createdById === user.id;
  if (!canDelete) return Response.json({ ok: false, error: 'حذف ارجاع فقط برای ارجاع‌کننده یا مدیر کامل است.' }, { status: 403 });
  if (referral.status === 'done' && !manager) {
    return Response.json({ ok: false, error: 'ارجاع انجام‌شده را فقط مدیر کامل می‌تواند حذف کند.' }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.letterReferral.delete({ where: { id: referralId } });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'referred',
      message: `ارجاع به ${referral.toUserName || 'واحد مقصد'} حذف شد.`,
      user,
    });
  });
  await logAction(user, { action: 'letters.referral.delete', targetType: 'letter', targetId: id, summary: `حذف ارجاع نامه «${referral.letter.subject}»` });
  return Response.json({ ok: true });
}
