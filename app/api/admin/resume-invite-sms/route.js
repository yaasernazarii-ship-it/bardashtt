import { getSessionUser } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { logAction } from '@/lib/audit';
import { resumeInviteRecipients, sendResumeInviteSms } from '@/lib/resumeInviteSms';

// دعوت به ساخت رزومه یک پیامکِ واقعی به هنرجویان است؛ فقط کسی که دسترسی «رزومه‌ها» دارد
// می‌تواند ببیند و بفرستد. شمارهٔ کامل هیچ‌وقت به مرورگر برنمی‌گردد.
async function requireManager() {
  const user = await getSessionUser();
  if (!user) return { error: Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 }) };
  if (!canUsePermission(user, 'resumes')) {
    return { error: Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const { error } = await requireManager();
  if (error) return error;

  const stats = await resumeInviteRecipients();
  return Response.json({ ok: true, ...stats });
}

export async function POST(request) {
  const { user, error } = await requireManager();
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const limit = Number(body?.limit) || 50;

  const summary = await sendResumeInviteSms({ limit, dryRun: false });
  if (summary.disabled) {
    return Response.json({ ok: false, error: 'ارسال پیامک خاموش است یا خط پیامک پیکربندی نشده.' }, { status: 400 });
  }

  await logAction(user, {
    action: 'resume.invite.sms',
    targetType: 'user',
    summary: `sent=${summary.sent} failed=${summary.failed} skipped=${summary.skipped}`,
  });

  return Response.json({ ok: true, ...summary });
}
