import {
  lettersGuard,
  prisma,
  addLetterEvent,
  clampText,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

// افزودن یادداشت داخلی روی نامه (برای همکاران دارای مجوز نامه‌نگاری)
export async function POST(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  const text = clampText(body?.body, 4000);
  if (!text) return Response.json({ ok: false, error: 'متن یادداشت را بنویسید.' }, { status: 400 });

  const letter = await prisma.letter.findUnique({ where: { id }, select: { id: true, subject: true } });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.letterNote.create({
      data: { letterId: id, body: text, userId: user.id, userName: user.displayName || user.username || user.phone || '' },
    });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'note',
      message: `یادداشت داخلی: ${text.slice(0, 200)}`,
      user,
    });
    return row;
  });

  await logAction(user, { action: 'letters.note.add', targetType: 'letter', targetId: id, summary: `یادداشت داخلی روی نامه «${letter.subject}»` });
  return Response.json({ ok: true, note: created }, { status: 201 });
}

// حذف یادداشت: فقط نویسنده یا مدیر کامل
export async function DELETE(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;
  const url = new URL(request.url);
  const noteId = clampText(url.searchParams.get('noteId'), 60);
  if (!noteId) return Response.json({ ok: false, error: 'شناسهٔ یادداشت مشخص نیست.' }, { status: 400 });

  const note = await prisma.letterNote.findUnique({ where: { id: noteId } });
  if (!note || note.letterId !== id) return Response.json({ ok: false, error: 'یادداشت پیدا نشد.' }, { status: 404 });
  if (note.userId !== user.id && !isFullManager(user)) {
    return Response.json({ ok: false, error: 'حذف یادداشت فقط برای نویسنده یا مدیر کامل است.' }, { status: 403 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.letterNote.delete({ where: { id: noteId } });
    await addLetterEvent(tx, { letterId: id, type: 'note', message: 'یادداشت داخلی حذف شد.', user });
  });
  return Response.json({ ok: true });
}
