import {
  lettersGuard,
  prisma,
  addLetterEvent,
  clampText,
  isDateKey,
  canActFor,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

// به‌روزرسانی پیگیری: علامت انجام‌شده/بازکردن، تغییر مهلت، مسئول، عنوان و شرح.
export async function PATCH(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, followupId } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const followup = await prisma.letterFollowUp.findUnique({
    where: { id: followupId },
    include: { letter: { select: { id: true, subject: true, createdById: true } } },
  });
  if (!followup || followup.letterId !== id) return Response.json({ ok: false, error: 'پیگیری پیدا نشد.' }, { status: 404 });

  const manager = isFullManager(user);
  const allowed = manager || followup.createdById === user.id || followup.userId === user.id || followup.letter.createdById === user.id;
  if (!allowed) return Response.json({ ok: false, error: 'اجازهٔ تغییر این پیگیری را ندارید.' }, { status: 403 });

  const data = {};
  if (Object.prototype.hasOwnProperty.call(body, 'done')) {
    data.done = Boolean(body.done);
    data.doneAt = data.done ? new Date() : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'dueDate')) {
    const v = String(body.dueDate || '').trim();
    if (v && !isDateKey(v)) return Response.json({ ok: false, error: 'قالب تاریخ نامعتبر است.' }, { status: 400 });
    data.dueDate = v || null;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'title')) data.title = clampText(body.title, 200) || null;
  if (Object.prototype.hasOwnProperty.call(body, 'note')) data.note = clampText(body.note, 1000);
  if (Object.prototype.hasOwnProperty.call(body, 'userId')) {
    const uid = clampText(body.userId, 60) || null;
    if (uid) {
      const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true, displayName: true, username: true, phone: true } });
      if (!u) return Response.json({ ok: false, error: 'مسئول پیگیری پیدا نشد.' }, { status: 400 });
      data.userId = u.id;
      data.userName = u.displayName || u.username || u.phone || '';
    } else {
      data.userId = null;
      data.userName = null;
    }
  }
  if (Object.keys(data).length === 0) return Response.json({ ok: false, error: 'تغییری ارسال نشده است.' }, { status: 400 });

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.letterFollowUp.update({ where: { id: followupId }, data });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'followup',
      message: data.done === true ? `پیگیری «${row.title || followup.title || 'پیگیری نامه'}» انجام‌شده علامت خورد.` : data.done === false ? `پیگیری «${row.title || followup.title || 'پیگیری نامه'}» دوباره باز شد.` : `پیگیری «${row.title || followup.title || 'پیگیری نامه'}» ویرایش شد.`,
      user,
    });
    return row;
  });

  await logAction(user, { action: 'letters.followup.update', targetType: 'letter', targetId: id, summary: `به‌روزرسانی پیگیری نامه «${followup.letter.subject}»` });
  return Response.json({ ok: true, followup: updated });
}

export async function DELETE(_request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id, followupId } = await params;

  const followup = await prisma.letterFollowUp.findUnique({
    where: { id: followupId },
    include: { letter: { select: { id: true, subject: true, createdById: true } } },
  });
  if (!followup || followup.letterId !== id) return Response.json({ ok: false, error: 'پیگیری پیدا نشد.' }, { status: 404 });

  const manager = isFullManager(user);
  if (!manager && followup.createdById !== user.id && followup.letter.createdById !== user.id) {
    return Response.json({ ok: false, error: 'حذف پیگیری فقط برای ثبت‌کننده یا مدیر کامل است.' }, { status: 403 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.letterFollowUp.delete({ where: { id: followupId } });
    await addLetterEvent(tx, { letterId: id, type: 'followup', message: `پیگیری «${followup.title || 'پیگیری نامه'}» حذف شد.`, user });
  });
  await logAction(user, { action: 'letters.followup.delete', targetType: 'letter', targetId: id, summary: `حذف پیگیری نامه «${followup.letter.subject}»` });
  return Response.json({ ok: true });
}
