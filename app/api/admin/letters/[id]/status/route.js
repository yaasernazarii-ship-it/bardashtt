import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  registerLetterTx,
  clampText,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { STATUS_LABEL, STATUSES, tehranDateKey } from '@/lib/letters';

export const runtime = 'nodejs';

const STATUS_KEYS = new Set(STATUSES.map((s) => s.key));

// گذارهای مجاز وضعیت. پیش‌نویس → ثبت → در جریان → امضا → ارسال → پاسخ/بایگانی.
// مدیر کامل می‌تواند نامه را لغو یا از بایگانی خارج کند؛ بقیه فقط گذارهای عادی.
const TRANSITIONS = {
  draft: ['registered', 'canceled'],
  registered: ['in_progress', 'pending_signature', 'dispatched', 'answered', 'archived', 'canceled'],
  in_progress: ['pending_signature', 'dispatched', 'answered', 'archived', 'canceled'],
  pending_signature: ['in_progress', 'signed', 'dispatched', 'canceled'],
  signed: ['dispatched', 'answered', 'archived', 'canceled'],
  dispatched: ['answered', 'archived', 'canceled'],
  answered: ['archived', 'canceled'],
  archived: ['in_progress', 'dispatched', 'answered'],
  canceled: ['draft', 'registered'],
};

export async function POST(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }
  const next = String(body?.status || '').trim();
  const note = clampText(body?.note, 400);
  if (!STATUS_KEYS.has(next)) return Response.json({ ok: false, error: 'وضعیت نامعتبر است.' }, { status: 400 });

  const letter = await prisma.letter.findUnique({
    where: { id },
    select: {
      id: true, subject: true, kind: true, status: true, publicCode: true,
      letterDate: true, receivedDate: true, sourceUnitId: true, targetUnitId: true,
      createdById: true,
      signatures: { select: { userId: true, status: true, role: true } },
      recipients: { select: { userId: true, kind: true } },
    },
  });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });

  if (letter.status === next) {
    return Response.json({ ok: false, error: 'نامه همین حالا در این وضعیت است.' }, { status: 400 });
  }
  const allowed = TRANSITIONS[letter.status] || [];
  if (!allowed.includes(next)) {
    return Response.json({ ok: false, error: `تغییر وضعیت از «${STATUS_LABEL[letter.status] || letter.status}» به «${STATUS_LABEL[next]}» مجاز نیست.` }, { status: 400 });
  }
  const manager = isFullManager(user);
  if (!manager && letter.createdById !== user.id) {
    // اقدام‌های حساس فقط برای مدیر کامل یا سازندهٔ نامه
    const sensitive = ['canceled', 'archived', 'answered', 'dispatched', 'registered'];
    if (sensitive.includes(next)) {
      return Response.json({ ok: false, error: 'این تغییر وضعیت فقط توسط مدیر کامل یا ثبت‌کنندهٔ نامه ممکن است.' }, { status: 403 });
    }
  }

  // ورود به «در انتظار امضا» وقتی امضاکنندهٔ در انتظاری وجود ندارد بی‌معناست.
  if (next === 'pending_signature' && !letter.signatures.some((s) => s.status === 'pending')) {
    return Response.json({ ok: false, error: 'برای این نامه امضاکننده‌ای تعریف نشده است. ابتدا امضاکنندگان را مشخص کنید.' }, { status: 400 });
  }
  // ثبت نامه: اگر هنوز شماره ثبت ندارد، همین‌جا شماره‌گذاری می‌شود.
  if (next === 'registered' && !letter.publicCode) {
    const result = await prisma.$transaction(async (tx) => {
      const fresh = await tx.letter.findUnique({ where: { id }, select: { id: true, kind: true, sourceUnitId: true, targetUnitId: true, letterDate: true, receivedDate: true, publicCode: true } });
      const nums = await registerLetterTx(tx, { letter: fresh, dateIso: fresh.letterDate || fresh.receivedDate || tehranDateKey(), user });
      if (note) {
        await addLetterEvent(tx, { letterId: id, type: 'status', message: note, user });
      }
      return nums;
    });
    await logAction(user, { action: 'letters.register', targetType: 'letter', targetId: id, summary: `ثبت نامه «${letter.subject}» با شماره ${result.registerNo}` });
    const targets = letter.recipients.filter((r) => r.kind !== 'bcc' && r.userId).map((r) => r.userId);
    await notifyLetterUsers(targets, {
      title: `نامه ثبت شد: ${letter.subject}`,
      body: `شماره ثبت ${result.registerNo} — اندیکاتور ${result.indicatorNo}`,
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-reg:${id}`,
    });
    return Response.json({ ok: true, status: 'registered', registerNo: result.registerNo, indicatorNo: result.indicatorNo, publicCode: result.publicCode });
  }

  const now = new Date();
  const data = { status: next };
  if (next === 'dispatched') {
    data.sentAt = now;
    data.deliveryMethod = body?.deliveryMethod || undefined;
  }
  if (next === 'archived') {
    data.archivedAt = now;
    data.closedAt = now;
  }
  if (next === 'canceled' || next === 'answered') {
    data.closedAt = next === 'canceled' ? now : null;
  }
  if (data.deliveryMethod === undefined) delete data.deliveryMethod;

  await prisma.$transaction(async (tx) => {
    await tx.letter.update({ where: { id }, data });
    await addLetterEvent(tx, {
      letterId: id,
      type: next === 'archived' ? 'archived' : next === 'dispatched' ? 'dispatched' : next === 'canceled' ? 'canceled' : 'status',
      message: `وضعیت نامه از «${STATUS_LABEL[letter.status] || letter.status}» به «${STATUS_LABEL[next]}» تغییر کرد.${note ? ` — ${note}` : ''}`,
      user,
    });
  });

  await logAction(user, { action: 'letters.status', targetType: 'letter', targetId: id, summary: `تغییر وضعیت نامه «${letter.subject}» به ${STATUS_LABEL[next]}` });

  if (['dispatched', 'answered', 'archived', 'canceled'].includes(next)) {
    const targets = letter.recipients.filter((r) => r.kind !== 'bcc' && r.userId).map((r) => r.userId);
    await notifyLetterUsers(targets, {
      title: `وضعیت نامه: ${STATUS_LABEL[next]}`,
      body: letter.subject,
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-status:${id}:${next}`,
    });
  }

  return Response.json({ ok: true, status: next });
}
