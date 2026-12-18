import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { smsOverview, recentSms, sendManualSms } from '@/lib/smsAdmin';

async function guard() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'sms')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const { error } = await guard();
  if (error) return error;

  const [overview, recent] = await Promise.all([smsOverview(), recentSms(25)]);
  return Response.json({ ok: true, overview, recent });
}

export async function POST(request) {
  const { user, error } = await guard();
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const audience = body?.audience === 'students' ? 'students' : null;

  // ارسال گروهی به همهٔ هنرجویان یک پیام واقعی به ده‌ها نفر است؛ عمداً فقط با
  // تأیید صریح در بدنه (confirm: 'send-all') انجام می‌شود تا با یک کلیک اشتباه نرود.
  if (audience && body?.confirm !== 'send-all') {
    return Response.json({ ok: false, error: 'برای ارسال گروهی، تأیید لازم است.' }, { status: 400 });
  }

  const result = await sendManualSms({
    text: body?.text,
    phone: body?.phone,
    userId: body?.userId,
    audience,
    actor: user,
  });

  if (!result.ok) return Response.json(result, { status: 400 });

  await logAction(user, {
    action: audience ? 'sms.group.send' : 'sms.send',
    targetType: 'sms',
    summary: audience
      ? `ارسال گروهی: ${result.sent} موفق، ${result.failed} ناموفق`
      : `ارسال پیامک دستی: ${result.sent ? 'موفق' : 'ناموفق'}`,
  });

  return Response.json(result);
}
