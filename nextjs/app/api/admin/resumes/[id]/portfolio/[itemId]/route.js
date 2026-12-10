import { prisma } from '@/lib/prisma';
import { getSessionUser, isManager } from '@/lib/auth';
import { logAction } from '@/lib/audit';
import { embedSrc } from '@/lib/embed';
import { loadContent } from '@/lib/siteContent';
import { sendTextSms, isTextSmsConfigured } from '@/lib/sms';
import { isValidPortfolioReason, portfolioReasonLabel } from '@/lib/resumeRejectReasons';

function value(input, limit) {
  if (typeof input !== 'string') return null;
  return input.trim().slice(0, limit) || null;
}

function smsPhone(raw) {
  const digits = String(raw || '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^\d]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return '0' + digits;
  if (/^989\d{9}$/.test(digits)) return '0' + digits.slice(2);
  return null;
}

// بررسی یک اتود. رد کردن نیازمند دلیل است و همان دلیل برای هنرجو پیامک می‌شود.
// هر اتود جدا بررسی می‌شود؛ تأیید یا رد یکی روی بقیه اثر ندارد.
export async function PATCH(request, { params }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isManager(user) || !['admin', 'editor'].includes(user.role)) {
    return Response.json({ ok: false, error: 'دسترسی بررسی نمونه‌کار فقط برای مدیر و ادیتور است.' }, { status: 403 });
  }
  const { id: resumeId, itemId } = await params;
  let body;
  try { body = await request.json(); }
  catch { return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 }); }

  const item = await prisma.actorPortfolioItem.findFirst({
    where: { id: itemId, resumeId },
    include: {
      resume: {
        select: {
          fullName: true,
          contactPhone: true,
          user: { select: { phone: true, displayName: true } },
        },
      },
    },
  });
  if (!item) return Response.json({ ok: false, error: 'نمونه‌کار یافت نشد.' }, { status: 404 });

  const data = {};
  if (body.title !== undefined) data.title = value(body.title, 150);
  if (body.description !== undefined) data.description = value(body.description, 1500);

  let rejectReason = null;
  let rejectNote = null;

  if (body.status !== undefined) {
    if (!['approved', 'rejected'].includes(body.status)) {
      return Response.json({ ok: false, error: 'وضعیت بررسی معتبر نیست.' }, { status: 400 });
    }
    if (item.type === 'video' && body.status === 'approved') {
      const aparatUrl = value(body.aparatUrl, 1000);
      if (!aparatUrl || !embedSrc(aparatUrl)) {
        return Response.json({ ok: false, error: 'برای انتشار ویدئو، لینک معتبر آپارات را ثبت کنید.' }, { status: 400 });
      }
      data.aparatUrl = aparatUrl;
    }
    if (body.status === 'rejected') {
      if (!isValidPortfolioReason(body.reason)) {
        return Response.json({ ok: false, error: 'دلیل رد اتود را از فهرست انتخاب کنید.' }, { status: 400 });
      }
      rejectReason = String(body.reason);
      rejectNote = typeof body.note === 'string' ? body.note.trim().slice(0, 300) || null : null;
      data.rejectReason = rejectReason;
      data.rejectNote = rejectNote;
    } else {
      // با تأیید، دلیل رد قبلی پاک می‌شود تا در صفحهٔ هنرجو نماند.
      data.rejectReason = null;
      data.rejectNote = null;
    }
    data.status = body.status;
    data.reviewedAt = new Date();
  }

  if (item.type === 'video' && body.aparatUrl !== undefined && data.aparatUrl === undefined) {
    const aparatUrl = value(body.aparatUrl, 1000);
    if (aparatUrl && !embedSrc(aparatUrl)) {
      return Response.json({ ok: false, error: 'لینک ویدئو معتبر نیست.' }, { status: 400 });
    }
    data.aparatUrl = aparatUrl;
  }
  if (!Object.keys(data).length) {
    return Response.json({ ok: false, error: 'تغییری برای ذخیره ارسال نشده است.' }, { status: 400 });
  }

  const updated = await prisma.actorPortfolioItem.update({ where: { id: item.id }, data });

  const fullName = item.resume?.fullName || item.resume?.user?.displayName || '';
  await logAction(user, {
    action: 'portfolio.review',
    targetType: 'actorPortfolio',
    targetId: item.id,
    summary: updated.status === 'rejected'
      ? `نمونه‌کار ${item.type === 'image' ? 'عکس' : 'ویدئوی'} «${fullName}» رد شد — ${portfolioReasonLabel(rejectReason)}`
      : `نمونه‌کار ${item.type === 'image' ? 'عکس' : 'ویدئوی'} «${fullName}» ${updated.status === 'approved' ? 'تأیید شد' : 'ویرایش شد'}.`,
  });

  let sms = { sent: false, reason: 'not_requested' };
  if (updated.status === 'rejected') {
    const t = await loadContent();
    if (String(t('resumeRejectSms.enabled') || '').trim() === 'خاموش') {
      sms = { sent: false, reason: 'disabled' };
    } else if (!isTextSmsConfigured()) {
      sms = { sent: false, reason: 'not_configured' };
    } else {
      const mobile = smsPhone(item.resume?.contactPhone || item.resume?.user?.phone);
      if (!mobile) {
        sms = { sent: false, reason: 'invalid_phone' };
      } else {
        const reasonText = [portfolioReasonLabel(rejectReason), rejectNote].filter(Boolean).join(' — ');
        const text = String(t('resumeRejectSms.text') || '')
          .split('{نام}').join(fullName)
          .split('{نوع}').join(item.type === 'image' ? 'عکس نمونه‌کار' : 'ویدئوی اتود')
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

  return Response.json({ ok: true, item: updated, sms });
}
