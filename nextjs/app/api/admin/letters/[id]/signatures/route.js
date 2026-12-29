import {
  lettersGuard,
  prisma,
  addLetterEvent,
  notifyLetterUsers,
  cleanSigners,
  clampText,
} from '@/lib/lettersServer';
import { isFullManager } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { SIGN_ROLE_LABEL, STATUS_LABEL } from '@/lib/letters';

export const runtime = 'nodejs';

// تعیین/جایگزینی فهرست امضاکنندگان و پاراف‌گیرندگان نامه.
// امضاهایی که قبلاً ثبت شده‌اند (signed) حفظ می‌شوند؛ فقط ردیف‌های در انتظار بازنویسی می‌شوند.
export async function POST(request, { params }) {
  const g = await lettersGuard();
  if (g.error) return g.error;
  const user = g.user;
  const { id } = await params;

  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const letter = await prisma.letter.findUnique({
    where: { id },
    select: { id: true, subject: true, status: true, createdById: true, signatures: true },
  });
  if (!letter) return Response.json({ ok: false, error: 'نامه پیدا نشد.' }, { status: 404 });
  if (['archived', 'canceled'].includes(letter.status)) {
    return Response.json({ ok: false, error: 'نامهٔ بایگانی‌شده یا لغوشده قابل تغییر نیست.' }, { status: 400 });
  }
  const manager = isFullManager(user);
  if (!manager && letter.createdById !== user.id) {
    return Response.json({ ok: false, error: 'تعیین امضاکنندگان فقط برای سازندهٔ نامه یا مدیر کامل است.' }, { status: 403 });
  }

  const signers = cleanSigners(body?.signers);
  if (signers.length === 0) return Response.json({ ok: false, error: 'حداقل یک امضاکننده انتخاب کنید.' }, { status: 400 });

  const signedIds = new Set(letter.signatures.filter((s) => s.status === 'signed').map((s) => s.userId));
  const pendingInput = signers.filter((s) => !signedIds.has(s.userId));
  if (pendingInput.length === 0) return Response.json({ ok: false, error: 'همهٔ امضاکنندگان انتخاب‌شده قبلاً امضا کرده‌اند.' }, { status: 400 });

  const users = await prisma.user.findMany({
    where: { id: { in: pendingInput.map((s) => s.userId) } },
    select: { id: true, displayName: true, username: true, phone: true, staffTitle: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const rows = pendingInput
    .filter((s) => userMap.has(s.userId))
    .map((s, idx) => {
      const u = userMap.get(s.userId);
      return {
        letterId: id,
        userId: s.userId,
        userName: s.userName || u.displayName || u.username || u.phone || '',
        title: s.title || u.staffTitle || null,
        role: s.role,
        status: 'pending',
        order: idx,
      };
    });
  if (rows.length === 0) return Response.json({ ok: false, error: 'کاربران انتخاب‌شده پیدا نشدند.' }, { status: 400 });

  await prisma.$transaction(async (tx) => {
    // فقط ردیف‌های در انتظار/ردشدهٔ قبلی حذف می‌شوند؛ امضاهای ثبت‌شده می‌مانند.
    await tx.letterSignature.deleteMany({ where: { letterId: id, status: { not: 'signed' } } });
    await tx.letterSignature.createMany({ data: rows });
    await addLetterEvent(tx, {
      letterId: id,
      type: 'signature',
      message: `امضاکنندگان نامه تعیین شدند: ${rows.map((r) => `${r.userName}${r.title ? ` (${r.title})` : ''}`).join('، ')}`,
      user,
    });
    await tx.letter.update({ where: { id }, data: { updatedAt: new Date() } });
  });

  await logAction(user, { action: 'letters.signers', targetType: 'letter', targetId: id, summary: `تعیین امضاکنندگان نامه «${letter.subject}»` });

  const notifyIds = rows.map((r) => r.userId).filter((uid) => uid !== user.id);
  await notifyLetterUsers(notifyIds, {
    title: `درخواست امضا: ${letter.subject}`,
    body: 'برای مشاهده و امضای نامه وارد سامانه شوید.',
    href: `/dashboard/admin/letters/${id}`,
    smsPrefix: `letter-sign:${id}:${Date.now()}`,
  });

  return Response.json({ ok: true, count: rows.length }, { status: 201 });
}
