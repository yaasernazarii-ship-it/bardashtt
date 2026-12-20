import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { loadContent } from '@/lib/siteContent';
import { sendTextSms, isTextSmsConfigured } from '@/lib/sms';
import { isValidPhotoReason, photoReasonLabel } from '@/lib/resumeRejectReasons';

const SMS_PHONE = (raw) => {
  const digits = String(raw || '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^\d]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return '0' + digits;
  if (/^989\d{9}$/.test(digits)) return '0' + digits.slice(2);
  return null;
};

// رد یک عکس معرفی با دلیل مشخص. هر عکس جدا بررسی می‌شود، پس رد یکی به بقیه
// کاری ندارد. پس از ثبت، دلیل برای هنرجو پیامک می‌شود.
export async function PATCH(request, { params }) {
  const user = await getSessionUser();
  if (!user || !['admin', 'editor'].includes(user.role)) {
    return Response.json({ ok: false, error: 'بررسی عکس فقط برای مدیر و ادیتور مجاز است.' }, { status: 403 });
  }

  const { id, photoId } = await params;
  let body;
  try { body = await request.json(); }
  catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const decision = body.approvalStatus;
  if (!['approved', 'rejected'].includes(decision)) {
    return Response.json({ ok: false, error: 'تصمیم بررسی معتبر نیست.' }, { status: 400 });
  }

  // دلیل فقط برای رد لازم است؛ برای تأیید نادیده گرفته می‌شود.
  let reason = null;
  let note = null;
  if (decision === 'rejected') {
    if (!isValidPhotoReason(body.reason)) {
      return Response.json({ ok: false, error: 'دلیل رد عکس را از فهرست انتخاب کنید.' }, { status: 400 });
    }
    reason = String(body.reason);
    note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) || null : null;
  }

  const resume = await prisma.actorResume.findUnique({
    where: { id },
    select: { userId: true, fullName: true, contactPhone: true, user: { select: { phone: true, displayName: true } } },
  });
  if (!resume?.userId) return Response.json({ ok: false, error: 'معرفی هنرجو یافت نشد.' }, { status: 404 });

  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${resume.userId} FOR UPDATE`;
    const result = await tx.resumePhoto.updateMany({
      where: { id: photoId, resumeId: id, approvalStatus: 'pending' },
      data: {
        approvalStatus: decision,
        rejectReason: reason,
        rejectNote: note,
        reviewedAt: new Date(),
      },
    });
    return result.count === 1;
  });
  if (!updated) {
    return Response.json({ ok: false, error: 'عکس قبلاً بررسی شده یا دیگر وجود ندارد؛ صفحه را دوباره بارگذاری کنید.' }, { status: 409 });
  }

  await logAction(user, {
    action: 'resume.photo.review',
    targetType: 'resume',
    targetId: id,
    summary: decision === 'approved'
      ? `عکس معرفی «${resume.fullName}» تأیید شد.`
      : `عکس معرفی «${resume.fullName}» رد شد — ${photoReasonLabel(reason)}`,
  });

  // پیامک دلیل رد به هنرجو؛ خطای پیامک تصمیم بررسی را برنمی‌گرداند.
  let sms = { sent: false, reason: 'not_requested' };
  if (decision === 'rejected') {
    const t = await loadContent();
    if (String(t('resumeRejectSms.enabled') || '').trim() === 'خاموش') {
      sms = { sent: false, reason: 'disabled' };
    } else if (!isTextSmsConfigured()) {
      sms = { sent: false, reason: 'not_configured' };
    } else {
      const mobile = SMS_PHONE(resume.contactPhone || resume.user?.phone);
      if (!mobile) {
        sms = { sent: false, reason: 'invalid_phone' };
      } else {
        const name = String(resume.fullName || resume.user?.displayName || '').trim();
        const reasonText = [photoReasonLabel(reason), note].filter(Boolean).join(' — ');
        const text = String(t('resumeRejectSms.text') || '')
          .split('{نام}').join(name)
          .split('{نوع}').join('عکس معرفی')
          .split('{دلیل}').join(reasonText);
        const result = await sendTextSms(mobile, text);
        sms = result.delivered
          ? { sent: true, messageId: String(result.messageId || result.packId || '') || null }
          : { sent: false, reason: String(result.detail || result.reason || 'failed').slice(0, 200) };

        await prisma.smsMessage.create({
          data: {
            phone: mobile,
            body: text,
            kind: 'resume_reject',
            status: sms.sent ? 'sent' : 'failed',
            providerId: sms.sent ? sms.messageId : null,
            error: sms.sent ? null : String(sms.reason || '').slice(0, 300),
            actorId: user.id,
            actorName: user.displayName || user.username || null,
          },
        }).catch(() => {});
      }
    }
  }

  return Response.json({ ok: true, approvalStatus: decision, sms });
}
