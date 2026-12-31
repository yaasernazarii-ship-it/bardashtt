// وب‌هوک رویداد تماس تلفنچی (تلفن گویا/ابر ی).
// در پنل تلفنچی → وب‌سرویس، آدرس این مسیر ثبت می‌شود و تلفنچی رویدادهای
// ringing و hangup را با فیلد webservice_token در ریشهٔ JSON می‌فرستد.
// فقط درخواستی که توکن وب‌سرویس درست دارد پذیرفته می‌شود؛ توکن هرگز در
// پاسخ یا پایگاه‌داده ثبت نمی‌شود.
import { verifyWebhookToken, recordCallEvent } from '@/lib/telefonchy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 64 * 1024;

function json(body, status) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
  // تلفنچی گاهی برای بررسی دسترس‌پذیری مسیر درخواست GET می‌فرستد.
  return json({ ok: true, endpoint: 'telefonchy-webhook' }, 200);
}

export async function POST(request) {
  let raw = '';
  try {
    raw = await request.text();
  } catch {
    return json({ ok: false }, 400);
  }
  if (raw.length > MAX_BODY_BYTES) return json({ ok: false }, 413);

  let payload = null;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ ok: false }, 400);
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return json({ ok: false }, 400);
  }

  const receivedToken = payload.webservice_token
    ?? request.headers.get('webservice-token')
    ?? '';

  let check;
  try {
    check = await verifyWebhookToken(typeof receivedToken === 'string' ? receivedToken : '');
  } catch {
    return json({ ok: false }, 500);
  }
  if (!check.ok) {
    if (check.reason === 'not_configured') {
      // توکنی هنوز در سایت تنظیم نشده؛ به تلفنچی خطای موقت می‌دهیم تا بعداً دوباره تلاش کند.
      return json({ ok: false }, 503);
    }
    return json({ ok: false }, 403);
  }

  try {
    const result = await recordCallEvent(payload);
    if (result.error) return json({ ok: false }, 400);
    return json({ ok: true }, 200);
  } catch {
    // خطای پایگاه‌داده: ۵۰۰ تا تلفنچی رویداد را از دست ندهد و دوباره بفرستد.
    return json({ ok: false }, 500);
  }
}
