import { prisma } from '@/lib/prisma';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { normalizePhone } from '@/lib/auth';
import { sendTextSms, isTextSmsConfigured } from '@/lib/sms';
import { readResultToken } from '@/lib/play/game';
import { clientIp, fail, json, sameOrigin } from '@/lib/play/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ثبت اختیاری شماره، بعد از گزارش. هر رضایت مستقل است و زمان خودش را می‌گیرد.
// تبلیغات هرگز پیش‌فرض روشن نیست و رد کردنش هیچ اثری روی بقیه ندارد.
export async function POST(request) {
  if (!sameOrigin(request)) return fail('درخواست معتبر نیست.', 403);

  const ip = clientIp(request);
  const rateKey = `play:lead:${ip}`;
  if (await isLocked(rateKey, { max: 6 })) {
    return fail('تعداد ارسال‌ها زیاد بود. کمی بعد دوباره تلاش کن.', 429, 'rate');
  }
  await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

  let body = {};
  try { body = await request.json(); } catch { return fail('درخواست نامعتبر است.', 400, 'bad-body'); }

  const attemptId = readResultToken(body.resultToken);
  if (!attemptId) return fail('لینک گزارش معتبر نیست.', 400, 'bad-token');

  const attempt = await prisma.playAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) return fail('این گزارش پیدا نشد.', 404, 'no-attempt');

  const phone = normalizePhone(body.phone);
  if (!phone) return fail('شمارهٔ موبایل معتبر نیست.', 400, 'bad-phone');

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : null;
  const consents = body.consents || {};
  const now = new Date();

  const data = {
    phone,
    name: name || null,
    gameSlug: (await prisma.playGame.findUnique({ where: { id: attempt.gameId }, select: { slug: true } }))?.slug || 'acting',
    score: attempt.score,
    source: typeof body.source === 'string' ? body.source.slice(0, 80) : null,
    consentReport: consents.report === true,
    consentReportAt: consents.report === true ? now : null,
    consentConsult: consents.consult === true,
    consentConsultAt: consents.consult === true ? now : null,
    consentMarketing: consents.marketing === true,
    consentMarketingAt: consents.marketing === true ? now : null,
    consentText: typeof body.consentText === 'string' ? body.consentText.slice(0, 2000) : null,
    status: consents.consult === true ? 'consult_requested' : 'new',
  };

  const lead = await prisma.playLead.upsert({
    where: { attemptId: attempt.id },
    create: { attemptId: attempt.id, ...data },
    update: data,
  });

  // پیامک لینک گزارش فقط اگر رضایت داده باشد و خط متنی پیکربندی شده باشد.
  let sms = { sent: false };
  if (data.consentReport && isTextSmsConfigured()) {
    const base = process.env.PUBLIC_SITE_URL || 'https://www.bardashtt.com';
    const link = `${base}/play/result/${body.resultToken}`;
    sms = await sendTextSms(phone, `گزارش اجرای تو در BARDASHT PLAY: ${link}`).catch(() => ({ sent: false }));
  }

  const masked = `${phone.slice(0, 4)}***${phone.slice(-2)}`;
  return json({ ok: true, masked, sms: Boolean(sms?.sent), id: lead.id });
}
