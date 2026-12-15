import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import {
  searchStudentsForSms,
  tuitionStudentContext,
  tuitionStudentsContext,
  sendTuitionPaymentSms,
  sendTuitionPaymentSmsBatch,
} from '@/lib/smsAdmin';

// انتخاب هنرجو (یکی یا چند نفر) و ارسال پیامک لینک پرداخت شهریه از صفحهٔ «پیامک‌ها».
// همان مجوز بخش پیامک (sms) کافی است؛ شمارهٔ کامل هنرجو هرگز به مرورگر برنمی‌گردد.
async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'sms')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

export async function GET(request) {
  const { error } = await guard();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const userIds = String(searchParams.get('userIds') || '').trim();

  if (userIds) {
    const ctx = await tuitionStudentsContext(userIds);
    return Response.json(ctx, { status: ctx.ok ? 200 : 400 });
  }

  const userId = String(searchParams.get('userId') || '').trim();
  if (userId) {
    const ctx = await tuitionStudentContext(userId);
    return Response.json(ctx, { status: ctx.ok ? 200 : 400 });
  }

  const students = await searchStudentsForSms(searchParams.get('q') || '');
  return Response.json({ ok: true, students });
}

export async function POST(request) {
  const { user, error } = await guard();
  if (error) return error;

  const body = await request.json().catch(() => ({}));

  // انتخاب چند هنرجو: items = [{ userId, paymentId } | { userId, title, amount }]
  if (Array.isArray(body?.items)) {
    const result = await sendTuitionPaymentSmsBatch({ items: body.items, actor: user });
    if (!result.ok) return Response.json(result, { status: 400 });

    await logAction(user, {
      action: 'sms.tuition.send',
      targetType: 'sms',
      summary: `پیامک لینک شهریه برای ${result.count} هنرجوی انتخاب‌شده: ${result.sent} ارسال، ${result.failed} ناموفق${result.created ? ` (${result.created} فاکتور جدید)` : ''}`,
    });

    return Response.json(result);
  }

  const result = await sendTuitionPaymentSms({
    userId: body?.userId,
    paymentId: body?.paymentId ? String(body.paymentId) : null,
    title: body?.title,
    amount: body?.amount,
    actor: user,
  });

  if (!result.ok) return Response.json(result, { status: 400 });

  await logAction(user, {
    action: 'sms.tuition.send',
    targetType: 'sms',
    summary: `پیامک لینک شهریه برای ${result.studentName}: ${result.delivered ? 'ارسال شد' : 'ناموفق'}${result.created ? ' (فاکتور جدید ساخته شد)' : ''}`,
  });

  return Response.json(result);
}
