import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import {
  listCooperationRequests,
  updateCooperationRequest,
  replyToCooperationRequest,
} from '@/lib/cooperationRequests';

// درخواست‌های فرم همکاری صفحهٔ برداشت سینمای پارس.
// دسترسی: مجوز «پشتیبانی آنلاین»، چون این درخواست‌ها همان صندوق پشتیبانی‌اند و
// مدیر/ادیتور به‌طور پیش‌فرض آن را دارند.
async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'support')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

export async function GET(request) {
  const g = await guard();
  if (g.error) return g.error;

  const status = new URL(request.url).searchParams.get('status') || 'all';
  const data = await listCooperationRequests({ status });
  return Response.json({ ok: true, ...data });
}

export async function PATCH(request) {
  const g = await guard();
  if (g.error) return g.error;

  const body = await request.json().catch(() => ({}));
  const id = String(body?.id || '');
  if (!id) return Response.json({ ok: false, error: 'شناسهٔ درخواست لازم است.' }, { status: 400 });

  const result = await updateCooperationRequest(id, { status: body?.status, read: body?.read });
  if (!result) return Response.json({ ok: false, error: 'درخواست یافت نشد.' }, { status: 404 });

  if (body?.status === 'closed' || body?.status === 'open') {
    await logAction(g.user, {
      action: 'cooperation.status',
      targetType: 'supportConversation',
      targetId: id,
      summary: body.status === 'closed' ? 'درخواست همکاری بررسی‌شده شد' : 'درخواست همکاری به انتظار بررسی برگشت',
    });
  }

  return Response.json({ ok: true, request: result });
}

// پاسخ به متقاضی: متن در همان رشتهٔ پشتیبانی ثبت می‌شود و با پیامک به موبایلش
// می‌رود، چون متقاضی فرم صفحه‌ای برای دیدن پاسخ ندارد.
export async function POST(request) {
  const g = await guard();
  if (g.error) return g.error;

  const body = await request.json().catch(() => ({}));
  const id = String(body?.id || '');
  if (!id) return Response.json({ ok: false, error: 'شناسهٔ درخواست لازم است.' }, { status: 400 });

  const result = await replyToCooperationRequest(id, {
    body: body?.body,
    sendSms: body?.sendSms !== false,
    actor: g.user,
  });
  if (!result.ok) return Response.json(result, { status: 400 });

  await logAction(g.user, {
    action: 'cooperation.reply',
    targetType: 'supportConversation',
    targetId: id,
    summary: result.sms?.sent
      ? 'پاسخ به درخواست همکاری ثبت و پیامک شد'
      : `پاسخ به درخواست همکاری ثبت شد (پیامک نرفت: ${result.sms?.reason || 'نامشخص'})`,
  });

  return Response.json(result);
}
