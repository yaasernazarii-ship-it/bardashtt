'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// پیمایش به بخشی که آدرس با «#» به آن اشاره می‌کند.
//
// صفحه‌های سایت پویا هستند و محتوا کمی بعد از تغییر مسیر می‌رسد؛ پیمایش
// خودکار مرورگر لحظه‌ای اجرا می‌شود که بخش هنوز در صفحه نیست و بی‌اثر می‌ماند.
// این کامپوننت تا پیدا شدن بخش چند بار کوتاه تلاش می‌کند و اگر کاربر در این
// فاصله خودش اسکرول کرد، دست از کار می‌کشد تا صفحه را از زیر دستش نکشد.
export default function HashJump() {
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;
    let settled = false;
    let tries = 0;

    const stop = () => { cancelled = true; };
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchmove', stop, { passive: true });

    const jump = () => {
      if (cancelled || settled) return;
      const id = decodeURIComponent(String(window.location.hash || '').replace(/^#/, ''));
      if (!id) return;

      const target = document.getElementById(id);
      if (target) {
        settled = true;
        target.scrollIntoView({ block: 'start' });
        return;
      }
      // حدود دو ثانیه فرصت می‌دهیم تا محتوای صفحه برسد.
      if (++tries > 32) return;
      setTimeout(jump, 60);
    };

    // اگر کاربر روی همین صفحه دوباره روی همان لینک بزند، هش عوض نمی‌شود و
    // رویداد hashchange هم نمی‌آید؛ پس با کلیک هم دوباره تلاش می‌کنیم.
    const retry = () => { settled = false; cancelled = false; tries = 0; jump(); };

    jump();
    window.addEventListener('hashchange', retry);
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', retry);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
    };
  }, [pathname]);

  return null;
}
