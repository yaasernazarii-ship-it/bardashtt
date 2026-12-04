'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const RELOAD_KEY = 'pwa-controller-reloaded';

export default function PwaRegistration() {
  const pathname = usePathname();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    // صفحهٔ فرم عمومی با لینک مستقیم در مرورگر داخلی پیام‌رسان‌ها باز می‌شود.
    // ثبت سرویس‌ورکر در WebView می‌تواند معطل بماند یا نصب نیمه‌کاره بماند و
    // صفحه را در وضعیت خراب نگه دارد؛ این صفحه به سرویس‌ورکر هیچ نیازی ندارد.
    if (pathname && pathname.startsWith('/f/')) return undefined;

    let registration;
    let reloading = false;
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');

    const syncDisplayMode = () => {
      const standalone = standaloneQuery.matches || window.navigator.standalone === true;
      document.documentElement.classList.toggle('pwa-standalone', standalone);
    };

    const reloadForUpdate = () => {
      // در برخی WebViewها (مرورگر داخلی پیام‌رسان‌ها) دسترسی به حافظهٔ نشست مسدود
      // است و استثنا پرتاب می‌کند؛ این نباید به خطای صفحه تبدیل شود.
      let seen = false;
      try { seen = sessionStorage.getItem(RELOAD_KEY) === '1'; } catch { seen = true; }
      if (reloading || seen) return;
      reloading = true;
      try { sessionStorage.setItem(RELOAD_KEY, '1'); } catch { /* بی‌اهمیت */ }
      window.location.reload();
    };

    const update = () => registration?.update().catch(() => {});
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') update();
    };
    const onMessage = (event) => {
      if (event.data?.type === 'PWA_REFRESH') reloadForUpdate();
    };

    syncDisplayMode();
    if (standaloneQuery.addEventListener) standaloneQuery.addEventListener('change', syncDisplayMode);
    else standaloneQuery.addListener(syncDisplayMode);
    navigator.serviceWorker.addEventListener('controllerchange', reloadForUpdate);
    navigator.serviceWorker.addEventListener('message', onMessage);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', update);

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((value) => {
        registration = value;
        try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* بی‌اهمیت */ }
        return registration.update();
      })
      .catch(() => {});

    return () => {
      if (standaloneQuery.removeEventListener) standaloneQuery.removeEventListener('change', syncDisplayMode);
      else standaloneQuery.removeListener(syncDisplayMode);
      navigator.serviceWorker.removeEventListener('controllerchange', reloadForUpdate);
      navigator.serviceWorker.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', update);
    };
  }, [pathname]);

  return null;
}
