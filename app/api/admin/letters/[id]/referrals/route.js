import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  actorName,
  clampText,
  isDateKey,
  canActFor,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { PRIORITIES, REFERRAL_STATUSES, STATUS_LABEL } from '@/lib/letters';

export const runtime = 'nodejs';

const PRIORITY_KEYS = new Set(PRIORITIES.map((p) => p.key));
const REF_STATUS_KEYS = new Set(REFERRAL_STATUSES.map((r) => r.key));
const OPEN = ['new', 'seen', 'in_progress'];

export async function POST(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const letter = await prisma.letter.findUnique({
    where: { id },
    select: { id: true, subject: true, status: true, sourceUnitId: true },
  });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });
  if (['archived', 'canceled'].includes(letter.status)) {
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل ارجاع نیست.' }, { status: 400 });
  }

  const toUserId = clampText(body?.toUserId, 60) || null;
  const toUnitId = clampText(body?.toUnitId, 60) || null;
  if (!toUserId && !toUnitId) return Response.json({ ok: false, error: 'مقصد ارجاع (کارمند یا واحد) را انتخاب کنید.' }, { status: 400 });

  const [toUser, toUnit] = await Promise.all([
    toUserId ? prisma.user.findUnique({ where: { id: toUserId }, select: { id: true, displayName: true, username: true, phone: true } }) : null,
    toUnitId ? prisma.orgUnit.findUnique({ where: { id: toUnitId }, select: { id: true, name: true } }) : null,
  ]);
  if (toUserId && !toUser) return Response.json({ ok: false, error: 'کارمند مقصد پیدا نشد.' }, { status: 400 });
  if (toUnitId && !toUnit) return Response.json({ ok: false, error: 'واحد مقصد پیدا نشد.' }, { status: 400 });

  const dueDate = String(body?.dueDate || '').trim();
  if (dueDate && !isDateKey(dueDate)) return Response.json({ ok: false, error: 'قالب مهلت ارجاع نامعتبر است.' }, { status: 400 });
  const priority = PRIORITY_KEYS.has(body?.priority) ? body.priority : 'normal';

  let parentId = clampText(body?.parentId, 60) || null;
  if (parentId) {
    const parent = await prisma.letterReferral.findUnique({ where: { id: parentId }, select: { id: true, letterId: true } });
    if (!parent || parent.letterId !== id) parentId = null;
  }

  const fromUnitId = clampText(body?.fromUnitId, 60) || letter.sourceUnitId || null;
  const toName = toUserId ? (toUser.displayName || toUser.username || toUser.phone || '') : (toUnit?.name || '');

  const created = await prisma.$transaction(async (tx) => {
    const referral = await tx.letterReferral.create({
      data: {
        letterId: id,
        fromUserId: user.id || null,
        fromUserName: actorName(user),
        fromUnitId,
        toUserId: toUser?.id || null,
        toUserName: toUser ? toName : null,
        toUnitId: toUnit?.id || null,
        note: clampText(body?.note, 1000),
        instruction: clampText(body?.instruction, 1000) || null,
        priority,
        dueDate: dueDate || null,
        status: 'new',
        parentId,
      },
    });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'referred',
      message: `ارجاع به ${toName}${dueDate ? ` (مهلت: ${dueDate})` : ''}${body?.note ? ` — ${clampText(body.note, 200)}` : ''}`,
      user,
      meta: { referralId: referral.id, toUserId: toUser?.id || null, toUnitId: toUnit?.id || null },
    });
    // نامهٔ ثبت‌شده با اولین ارجاع وارد جریان کار می‌شود.
    if (letter.status === 'registered') {
      await tx.letter.update({ where: { id }, data: { status: 'in_progress' } });
      await addLetterEvent(tx, { letterId: id, type: 'status', message: `وضعیت نامه از «${STATUS_LABEL.registered}» به «${STATUS_LABEL.in_progress}» تغییر کرد.`, user });
    } else {
      await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
    }
    return referral;
  });

  await logAction(user, { action: 'letters.refer', targetType: 'letter', targetId: id, summary: `ارجاع نامه «${letter.subject}» به ${toName}` });

  if (toUser?.id && toUser.id !== user.id) {
    await notifyLetterUsers([toUser.id], {
      title: `ارجاع نامه: ${letter.subject}`,
      body: `${body?.note ? clampText(body.note, 120) : 'برای بررسی و اقدام'}`,
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-ref:${created.id}`,
    });
  } else if (toUnit?.id) {
    // اعضای واحد مقصد اعلان می‌گیرند.
    const members = await prisma.orgUnitMember.findMany({ where: { unitId: toUnit.id }, select: { userId: true } }).catch(() => []);
    const ids = members.map((m) => m.userId).filter((uid) => uid !== user.id);
    await notifyLetterUsers(ids, {
      title: `ارجاع نامه به ${toUnit.name}: ${letter.subject}`,
      body: body?.note ? clampText(body.note, 120) : 'برای بررسی و اقدام',
      href: `/dashboard/admin/letters/${id}`,
      smsPrefix: `letter-ref:${created.id}`,
    });
  }

  return Response.json({ ok: true, referral: created }, { status: 201 });
}
