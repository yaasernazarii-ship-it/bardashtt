'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';

// دکمهٔ شناور «بازی» — بالای دکمهٔ «پاسخ‌گو ۲۴ ساعته» در همان ستون دکمه‌های
// شناور، تا از ردیف صفحات جدا باشد و همیشه در دسترس بماند.
//
// ۱۵ ثانیه پس از ورود، اگر بازدیدکننده هنوز داخل بازی نباشد، یک حباب کوتاه
// پیشنهاد بازی نشان داده می‌شود. این پیشنهاد در هر نشست فقط یک‌بار می‌آید،
// با دکمهٔ بستن و بدون هیچ هدایت خودکار؛ اگر پیشنهاد بسته شود، تا نشست بعد
// دوباره نمی‌آید.
const SUGGEST_KEY = 'bardasht:play-suggested';
const SUGGEST_DELAY = 15000;

export default function PlayFab({ label, hint, href = '/play/acting/start' }) {
  const pathname = usePathname();
  // داخل خود بازی (یا گزارش) پیشنهاد دادن بازی معنی ندارد.
  const inPlay = pathname === '/play' || pathname.startsWith('/play/');
  const [nudge, setNudge] = useState(false);

  useEffect(() => {
    if (inPlay) return;
    let already = false;
    try { already = sessionStorage.getItem(SUGGEST_KEY) === '1'; } catch { /* ignore */ }
    if (already) return;
    const id = setTimeout(() => {
      try { sessionStorage.setItem(SUGGEST_KEY, '1'); } catch { /* ignore */ }
      setNudge(true);
    }, SUGGEST_DELAY);
    return () => clearTimeout(id);
  }, [inPlay]);

  if (inPlay) return null;

  function dismiss() {
    setNudge(false);
    try { sessionStorage.setItem(SUGGEST_KEY, '1'); } catch { /* ignore */ }
  }

  return (
    <div className={`play-fab${nudge ? ' is-nudging' : ''}`}>
      {nudge ? (
        <div className="play-fab__hint" role="status">
          <p>{hint || 'بازی هم هست: سه صحنه، پانزده تصمیم، گزارش رایگان.'}</p>
          <button
            type="button"
            className="play-fab__close"
            onClick={dismiss}
            aria-label="بستن پیشنهاد بازی"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      ) : null}

      <Link
        href={href}
        className="play-fab__btn"
        onClick={() => { try { sessionStorage.setItem(SUGGEST_KEY, '1'); } catch { /* ignore */ } }}
        aria-label={label || 'بازی'}
      >
        <Icon name="clapperboard" size={22} />
        <span className="play-fab__label">{label || 'بازی'}</span>
      </Link>
    </div>
  );
}
