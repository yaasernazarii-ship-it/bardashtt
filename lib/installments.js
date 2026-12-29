import { randomBytes } from 'crypto';

// اقساط ثبت‌نام فرم. جمع اقساط همیشه دقیقاً برابر مبلغ کل است: تقسیم صحیح انجام
// می‌شود و باقی‌ماندهٔ ریالی به قسط آخر اضافه می‌شود تا مجموع کم یا زیاد نشود.
const MIN_INSTALLMENTS = 1;
const MAX_INSTALLMENTS = 24;
const MIN_INSTALLMENT_AMOUNT = 10000; // حداقلِ هر قسط به تومان

export function normalizeInstallments(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_INSTALLMENTS, Math.max(MIN_INSTALLMENTS, n));
}

// فاصلهٔ اقساط: حداقل ۱ روز، حداکثر یک سال؛ پیش‌فرض ماهانه.
export function normalizeIntervalDays(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.min(365, Math.max(1, n));
}

/**
 * مبلغ‌ها را بین اقساط تقسیم می‌کند.
 * @returns {number[]} آرایهٔ مبلغ هر قسط به تومان
 */
export function splitAmount(total, count) {
  const n = normalizeInstallments(count);
  const amount = Math.max(0, Math.round(Number(total) || 0));
  const base = Math.floor(amount / n);
  const parts = Array.from({ length: n }, () => base);
  parts[n - 1] += amount - base * n; // باقی‌مانده روی قسط آخر
  return parts;
}

// تاریخ سررسید: قسط اول «همین حالا» (درگاه فوری)، بقیه با فاصلهٔ روزها.
export function dueDates(count, intervalDays, start = new Date()) {
  const n = normalizeInstallments(count);
  const gap = normalizeIntervalDays(intervalDays);
  return Array.from({ length: n }, (_, i) => new Date(start.getTime() + i * gap * 24 * 60 * 60 * 1000));
}

// آیا این تعداد قسط برای این مبلغ معقول است؟ هر قسط نباید کمتر از حداقل باشد.
export function installmentsAllowed(total, count) {
  const n = normalizeInstallments(count);
  if (n <= 1) return true;
  const parts = splitAmount(total, n);
  return parts.every((p) => p >= MIN_INSTALLMENT_AMOUNT);
}

export function newPayToken() {
  return randomBytes(16).toString('hex');
}

// برچسب فارسی شمارهٔ قسط برای پیام‌ها و پنل.
export function installmentLabel(number, count) {
  return `قسط ${Number(number).toLocaleString('fa-IR')} از ${Number(count).toLocaleString('fa-IR')}`;
}
