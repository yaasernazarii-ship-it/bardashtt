import { cookies } from 'next/headers';
import { getSessionUser, isPrimaryAdmin, SESSION_COOKIE, hashSessionToken } from '@/lib/auth';
import { listActiveSessions } from '@/lib/sessions';

export const dynamic = 'force-dynamic';

// فهرست نشست‌های فعال برای مدیر اصلی. نشستِ خودِ همین درخواست با `current: true`
// برمی‌گردد تا مدیر بداند کدام دستگاه خودش است و اشتباهی بیرونش نکند.
export async function GET() {
  const actor = await getSessionUser();
  if (!actor) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!isPrimaryAdmin(actor)) return Response.json({ ok: false, error: 'فقط مدیر اصلی دسترسی دارد.' }, { status: 403 });

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const sessions = await listActiveSessions({
    currentTokenHash: token ? hashSessionToken(token) : null,
  });

  return Response.json({ ok: true, sessions });
}
