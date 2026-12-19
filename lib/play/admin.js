import { canUsePermission } from '@/lib/staffPermissions';

// هر API پنل بازی با مجوز خودش باز می‌شود؛ ادمین و ادیتور همه را دارند.
export function denyUnless(user, permission) {
  if (!user) return Response.json({ ok: false, error: 'ابتدا وارد شوید.' }, { status: 401 });
  if (!canUsePermission(user, permission)) {
    return Response.json({ ok: false, error: 'دسترسی لازم را ندارید.' }, { status: 403 });
  }
  return null;
}

export function maskPhone(phone) {
  const p = String(phone || '');
  if (p.length < 6) return p;
  return `${p.slice(0, 4)}***${p.slice(-2)}`;
}

export function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
