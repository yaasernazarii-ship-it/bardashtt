import { randomBytes, timingSafeEqual } from 'crypto';
import { prisma } from '@/lib/prisma';
import { sendMessage, isBaleConfigured } from '@/lib/bale';
import { isLocked, recordFailure } from '@/lib/rateLimit';
import { answerSupportMessage } from '@/lib/supportBot';
import { loadContent } from '@/lib/siteContent';
import { withTimeout } from '@/lib/withTimeout';

const ADMIN_URL = 'https://www.bardashtt.com/dashboard/admin/support';

function serializeMessage(m) {
  return { id: m.id, role: m.role, body: m.body, createdAt: m.createdAt.toISOString() };
}

function visitorIp(request) {
  return String(request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '')
    .split(',')[0].trim().slice(0, 64) || 'unknown';
}

// فقط صاحب گفت‌وگو (دارندهٔ توکن تصادفی) می‌تواند آن را بخواند یا به آن پیام بدهد.
// مقایسه با زمان ثابت انجام می‌شود تا طول/محتوای توکن از راه زمان پاسخ لو نرود.
function visitorTokenMatches(conversation, supplied) {
  const a = Buffer.from(String(conversation?.visitorToken || ''), 'utf8');
  const b = Buffer.from(String(supplied || ''), 'utf8');
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

// بازدیدکننده: ایجاد گفتگو یا افزودن پیام جدید.
export async function POST(request) {
  try {
    // محدودسازی نرخ: هر IP حداکثر ۲۰ پیام در ۱۰ دقیقه
    const ip = visitorIp(request);
    const rateKey = `support:${ip}`;
    if (await isLocked(rateKey, { max: 20 })) {
      return Response.json({ ok: false, error: 'پیام‌های زیادی ارسال شده. کمی بعد دوباره تلاش کنید.' }, { status: 429 });
    }

    const data = await request.json();
    const name = String(data.name || '').trim().slice(0, 80);
    const phone = String(data.phone || '').trim().slice(0, 30);
    const message = String(data.message || '').trim().slice(0, 2000);
    const conversationId = String(data.conversationId || '').trim();
    const visitorToken = String(data.visitorToken || '').trim().slice(0, 128);

    if (!message) {
      return Response.json({ ok: false, error: 'پیام خالی است.' }, { status: 400 });
    }

    let conversation = null;
    if (conversationId) {
      const existing = await prisma.supportConversation.findUnique({ where: { id: conversationId } });
      // اگر توکن بازدیدکننده با گفت‌وگو نخواند، آن را نمی‌پذیریم و گفت‌وگوی تازه‌ای
      // ساخته می‌شود؛ پس کسی نمی‌تواند با حدس شناسه در گفت‌وگوی دیگری پیام بگذارد.
      if (existing && visitorTokenMatches(existing, visitorToken)) conversation = existing;
    }

    if (!conversation) {
      if (!name) return Response.json({ ok: false, error: 'نام الزامی است.' }, { status: 400 });
      conversation = await prisma.supportConversation.create({
        data: {
          visitorName: name,
          visitorPhone: phone || null,
          visitorToken: randomBytes(24).toString('hex'),
        },
      });
    }

    await prisma.supportMessage.create({
      data: { conversationId: conversation.id, role: 'visitor', body: message },
    });
    await prisma.supportConversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date(), adminUnread: { increment: 1 }, status: 'open' },
    });

    await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

    // پاسخ خودکار ۲۴ ساعته: بازدیدکننده منتظر ادمین نمی‌ماند.
    // اگر هوش مصنوعی کند یا خطا بدهد، پیام کاربر در هر حال برای مدیر ثبت
    // می‌شود و چت نمی‌شکند؛ فقط پاسخ خودکار نمی‌آید.
    let autoReply = null;
    // مدیر می‌تواند پاسخ خودکار را از پنل خاموش کند؛ پیام کاربر در هر حال ثبت می‌شود.
    let botOn = true;
    try {
      const t = await loadContent();
      botOn = String(t('nav.support.bot') || '').trim() !== 'خاموش';
    } catch { botOn = true; }

    if (botOn) try {
      const recent = await prisma.supportMessage.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: { role: true, body: true },
      });
      const history = recent.reverse();
      const result = await withTimeout(
        () => answerSupportMessage(message, { history }),
        20000,
        null,
      );
      if (result?.answer) {
        const saved = await prisma.supportMessage.create({
          data: { conversationId: conversation.id, role: 'bot', body: result.answer },
        });
        // گزینه‌های پیشنهادی در دیتابیس ذخیره نمی‌شوند؛ فقط همان لحظه به چت
        // داده می‌شوند تا بازدیدکننده با یک کلیک ادامه بدهد.
        autoReply = { ...serializeMessage(saved), suggestions: Array.isArray(result.suggestions) ? result.suggestions : [] };
      }
    } catch (error) {
      // پاسخ خودکار اختیاری است؛ پیام کاربر از دست نمی‌رود. خطا برای عیب‌یابی
      // در لاگ می‌ماند تا اگر روزی پاسخ‌گویی از کار افتاد، دلیلش پیدا باشد.
      console.error('support_auto_reply_failed', error?.message || error);
    }

    if (isBaleConfigured()) {
      const ping = [
        '💬 پیام جدید در چت آنلاین سایت',
        `نام: ${conversation.visitorName}`,
        conversation.visitorPhone ? `موبایل: ${conversation.visitorPhone}` : null,
        `پیام: ${message}`,
        `پاسخ از پنل: ${ADMIN_URL}`,
      ].filter(Boolean).join('\n');
      sendMessage(ping).catch(() => {});
    }

    return Response.json({ ok: true, conversationId: conversation.id, visitorToken: conversation.visitorToken, autoReply });
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }
}

// بازدیدکننده: دریافت پیام‌های جدید (polling) بر اساس زمان.
export async function GET(request) {
  try {
    // محدودسازی نرخ خواندن: جلوگیری از پیمایش انبوهِ شناسه‌ها برای یافتن گفت‌وگوی دیگران.
    const ip = visitorIp(request);
    const rateKey = `support-read:${ip}`;
    if (await isLocked(rateKey, { max: 600 })) {
      return Response.json({ ok: false, error: 'تعداد درخواست‌ها زیاد بود. کمی بعد دوباره تلاش کنید.' }, { status: 429 });
    }
    await recordFailure(rateKey, { windowMs: 10 * 60 * 1000 });

    const { searchParams } = new URL(request.url);
    const conversationId = String(searchParams.get('conversationId') || '').trim();
    const visitorToken = String(searchParams.get('visitorToken') || '').trim().slice(0, 128);
    const after = searchParams.get('after');
    if (!conversationId) return Response.json({ ok: false, error: 'گفتگو مشخص نیست.' }, { status: 400 });

    const conversation = await prisma.supportConversation.findUnique({ where: { id: conversationId } });
    // پاسخ «یافت نشد» برای شناسهٔ ناموجود و توکن نادرست یکسان است تا وجود گفت‌وگو لو نرود.
    if (!conversation || !visitorTokenMatches(conversation, visitorToken)) {
      return Response.json({ ok: false, error: 'گفتگو یافت نشد.' }, { status: 404 });
    }

    const where = { conversationId };
    if (after) {
      const afterDate = new Date(after);
      if (!Number.isNaN(afterDate.getTime())) where.createdAt = { gt: afterDate };
    }

    const messages = await prisma.supportMessage.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });

    return Response.json({ ok: true, messages: messages.map(serializeMessage) });
  } catch {
    return Response.json({ ok: false, error: 'درخواست نامعتبر است.' }, { status: 400 });
  }
}
