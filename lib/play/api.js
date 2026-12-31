import { cookies } from 'next/headers';
import { PLAY_COOKIE, PLAY_COOKIE_DAYS, hashVisitor, newVisitorToken } from './game';

export function clientIp(request) {
  return String(request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '')
    .split(',')[0].trim().slice(0, 64) || 'unknown';
}

export function siteHost(request) {
  return String(request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(':')[0];
}

// CSRF: همهٔ POSTها sameSite=lax هستند و علاوه بر آن، مبدأ درخواست باید همان
// دامنهٔ سایت باشد. درخواستی که Origin ندارد (مثلاً بعضی کلاینت‌های بومی) رد
// نمی‌شود، ولی درخواستی که Origin غریبه دارد رد می‌شود.
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).hostname === siteHost(request);
  } catch {
    return false;
  }
}

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

export function fail(message, status = 400, code = null) {
  return json({ ok: false, error: message, code }, status);
}

// کوکی بازدیدکننده را می‌خواند و اگر نبود می‌سازد. مقدار خام هرگز جایی ذخیره
// نمی‌شود؛ فقط هش آن.
export async function visitorFromRequest() {
  const store = await cookies();
  let token = store.get(PLAY_COOKIE)?.value || '';
  let created = false;
  if (!token || token.length < 20) {
    token = newVisitorToken();
    created = true;
    store.set(PLAY_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: PLAY_COOKIE_DAYS * 24 * 60 * 60,
    });
  }
  return { token, created, visitorHash: hashVisitor(token) };
}

export async function visitorHashOnly() {
  const store = await cookies();
  const token = store.get(PLAY_COOKIE)?.value || '';
  if (!token) return null;
  return hashVisitor(token);
}

// مهلت هر لحظه. تحمل شبکه (۲ ثانیه) به سرور اضافه می‌شود، نه به کلاینت.
export function beatDeadline(seconds, tolerance = 2) {
  const now = Date.now();
  return { startedAt: new Date(now), deadlineAt: new Date(now + (Number(seconds) + Number(tolerance)) * 1000) };
}

export function msLeft(deadline) {
  if (!deadline) return 0;
  return Math.max(0, new Date(deadline).getTime() - Date.now());
}
