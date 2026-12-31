import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import {
  getTelefonchyConfig,
  normalizeCallPhone,
  requestTelefonchySmartCall,
} from '@/lib/telefonchy';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'calls')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

function maskPhone(phone) {
  const value = String(phone || '');
  if (value.length < 8) return value;
  return `${value.slice(0, 4)}***${value.slice(-3)}`;
}

// تماس سریع: ابتدا داخلیِ انتخاب‌شده زنگ می‌خورد و بعد مشتری وصل می‌شود.
export async function POST(request) {
  const { user, error } = await guard();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const rawTo = body && typeof body === 'object' ? (body.to ?? body.phone ?? '') : '';
  const to = normalizeCallPhone(rawTo);
  if (!to || !/^09\d{9}$/.test(to)) {
    return Response.json({ ok: false, error: 'شمارهٔ مقصد معتبر نیست (نمونه: ۰۹۱۲۱۲۳۴۵۶۷).' }, { status: 400 });
  }

  const config = await getTelefonchyConfig();
  if (!config.token) {
    return Response.json({ ok: false, error: 'ابتدا توکن وب‌سرویس تلفنچی را ذخیره کنید.' }, { status: 400 });
  }
  if (!config.serviceId || !config.exten) {
    return Response.json({ ok: false, error: 'سرویس و داخلیِ تماس سریع هنوز انتخاب نشده است.' }, { status: 400 });
  }

  const result = await requestTelefonchySmartCall({
    token: config.token,
    serviceId: config.serviceId,
    exten: config.exten,
    to,
  });

  await logAction(user, {
    action: 'telefonchy.smartcall',
    targetType: 'telefonchy',
    targetId: result.ok ? result.requestId || null : null,
    summary: result.ok
      ? `درخواست تماس سریع به ${maskPhone(to)} — وضعیت ${result.callStatus || 'ثبت‌شده'}`
      : `تماس سریع به ${maskPhone(to)} ناموفق: ${String(result.error || '').slice(0, 180)}`,
  });

  if (!result.ok) {
    return Response.json({ ok: false, error: result.error || 'تماس سریع برقرار نشد.' }, { status: 502 });
  }

  return Response.json({
    ok: true,
    requestId: result.requestId,
    callStatus: result.callStatus,
    message: 'درخواست تماس سریع ثبت شد؛ اکنون گوشی داخلی انتخاب‌شده زنگ می‌زند و پس از پاسخ به مشتری وصل می‌شود.',
  });
}
