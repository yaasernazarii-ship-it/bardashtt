'use client';

import { useEffect } from 'react';

// اگر مرورگر صفحه‌ای را از بیلد قدیمی باز نگه داشته باشد، شبکه/وی‌پی‌ان یا
// افزونه‌ای فایل استایل را ببندد، یا نسخهٔ خرابی در کش بنشیند، صفحه بدون CSS
// می‌ماند و ظاهرش به‌هم می‌ریزد. این محافظ هم شکست بارگذاری فایل‌ها را می‌گیرد و
// هم بعد از بارگذاری کامل بررسی می‌کند که استایل واقعاً اعمال شده باشد؛ در این
// صورت صفحه را یک‌بار (حداکثر هر دو دقیقه) تازه می‌کند تا نسخهٔ سالم بیاید و
// کاربر مجبور به رفرش دستی نباشد.
const KEY = 'brd-asset-reload';
const STYLE_KEY = 'brd-style-reload';
const COOLDOWN = 120000;
const STYLE_COOLDOWN = 12 * 60 * 60 * 1000;

function reloadOnce(key = KEY, cooldown = COOLDOWN) {
  let last = 0;
  try { last = Number(localStorage.getItem(key)) || 0; } catch { return; }
  if (Date.now() - last < cooldown) return;
  try { localStorage.setItem(key, String(Date.now())); } catch { /* بی‌اهمیت */ }
  window.location.reload();
}

const ASSET_ERROR = /ChunkLoadError|Loading (CSS )?chunk [^ ]+ failed|error loading dynamically imported module/i;

// نشانهٔ اعمال‌شدن globals.css: متغیر رنگ سراسری. اگر مقدار آن خالی باشد،
// استایل صفحه به مرورگر نرسیده یا اعمال نشده است.
function stylesApplied() {
  const root = document.querySelector('.home-hero, .page-header, .site-header, main, body');
  if (!root) return true;
  const probe = getComputedStyle(document.documentElement).getPropertyValue('--dark').trim();
  if (!probe) return false;
  return getComputedStyle(root).fontFamily !== '';
}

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

    // بعد از کامل‌شدن بارگذاری، یک فاصلهٔ کوتاه می‌دهیم تا استایل‌ها فرصت اعمال
    // داشته باشند؛ اگر همچنان اعمال نشده بودند، یک تازه‌سازی خودکار انجام می‌شود.
    let timer;
    const verifyApplied = () => {
      timer = setTimeout(() => {
        if (!stylesApplied()) reloadOnce(STYLE_KEY, STYLE_COOLDOWN);
      }, 1500);
    };
    if (document.readyState === 'complete') verifyApplied();
    else window.addEventListener('load', verifyApplied, { once: true });

    return () => {
      clearTimeout(timer);
      window.removeEventListener('error', onError, true);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('load', verifyApplied);
    };
  }, []);

  return null;
}
