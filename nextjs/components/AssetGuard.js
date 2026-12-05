'use client';

import { useEffect } from 'react';

// اگر مرورگر صفحه‌ای را از بیلد قدیمی باز نگه داشته باشد (یا شبکه/مرورگر درونی
// پیام‌رسان‌ها بخشی از فایل‌های استایل را دریافت نکند)، صفحه بدون CSS می‌ماند.
// این محافظ همان لحظه صفحه را یک‌بار و فقط یک‌بار در دو دقیقه تازه می‌کند تا
// نسخهٔ هم‌خوان با بیلد جاری بار شود؛ در غیر این صورت کاربر مجبور است دستی
// صفحه را رفرش کند.
const KEY = 'brd-asset-reload';
const COOLDOWN = 120000;

function reloadOnce() {
  let last = 0;
  try { last = Number(localStorage.getItem(KEY)) || 0; } catch { return; }
  if (Date.now() - last < COOLDOWN) return;
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* بی‌اهمیت */ }
  window.location.reload();
}

const ASSET_ERROR = /ChunkLoadError|Loading (CSS )?chunk [^ ]+ failed|error loading dynamically imported module/i;

export default function AssetGuard() {
  useEffect(() => {
    const onError = (event) => {
      const el = event.target;
      if (el && el.tagName === 'LINK' && el.rel === 'stylesheet') {
        reloadOnce();
        return;
      }
      if (el && el.tagName === 'SCRIPT' && el.src?.includes('/_next/static/')) {
        reloadOnce();
        return;
      }
      if (ASSET_ERROR.test(event.message || '')) reloadOnce();
    };
    const onRejection = (event) => {
      const reason = event.reason;
      if (ASSET_ERROR.test(String(reason?.message || reason || ''))) reloadOnce();
    };

    window.addEventListener('error', onError, true);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
