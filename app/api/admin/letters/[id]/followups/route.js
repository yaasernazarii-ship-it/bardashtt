import {
  lettersGuard,
  prisma,
  addLetterEvent,
  clampText,
  isDateKey,
  canActFor,
} from '@/lib/lettersServer';
import { logAction } from '@/lib/audit';
import { formatShamsi } from '@/lib/letters';

export const runtime = 'nodejs';

// ایجاد پیگیری/مهلت برای نامه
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
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل پیگیری جدید نیست.' }, { status: 400 });
  }

  const title = clampText(body?.title, 200) || 'پیگیری نامه';
  const note = clampText(body?.note, 1000);
  const dueDate = String(body?.dueDate || '').trim();
  if (dueDate && !isDateKey(dueDate)) return Response.json({ ok: false, error: 'قالب تاریخ پیگیری نامعتبر است.' }, { status: 400 });

  let userId = clampText(body?.userId, 60) || null;
  let userName = null;
  if (userId) {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, displayName: true, username: true, phone: true } });
    if (!u) return Response.json({ ok: false, error: 'مسئول پیگیری پیدا نشد.' }, { status: 400 });
    userName = u.displayName || u.username || u.phone || '';
  }

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.letterFollowUp.create({
      data: {
        letterId: id,
        title,
        note,
        dueDate: dueDate || null,
        userId: userId || user.id,
        userName: userName || user.displayName || user.username || user.phone || '',
        createdById: user.id,
        createdByName: user.displayName || user.username || user.phone || '',
      },
    });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'followup',
      message: `پیگیری «${title}»${dueDate ? ` با مهلت ${formatShamsi(dueDate)}` : ''} ثبت شد.${note ? ` — ${note.slice(0, 150)}` : ''}`,
      user,
    });
    await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
    return row;
  });

  await logAction(user, { action: 'letters.followup.add', targetType: 'letter', targetId: id, summary: `ثبت پیگیری نامه «${letter.subject}»` });
  return Response.json({ ok: true, followup: created }, { status: 201 });
}
