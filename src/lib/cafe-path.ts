// پیشوند مسیر کافه — برای جاهایی که basePath خودکار اعمال نمی‌شود.
// تگ‌های <img>، <a> خام و مقادیر متنیِ داخل داده (مثل عکس محصول از پنل)
// از basePath پیروی نمی‌کنند، پس دستی به /cafe می‌روند.
export const CAFE_BASE = '/cafe';

export function withCafeBase(path: string | undefined | null): string {
  if (!path) return '';
  if (!path.startsWith('/')) return path;
  if (path === CAFE_BASE || path.startsWith(`${CAFE_BASE}/`)) return path;
  return `${CAFE_BASE}${path}`;
}
