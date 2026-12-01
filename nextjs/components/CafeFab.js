'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';

// دکمهٔ شناور «کافه کتاب برداشت» — بالای دکمهٔ پشتیبانی.
// متن و نشانی از پنل مدیریت و محتوا می‌آید؛ نشانی خالی یعنی دکمه پنهان شود.
// نشانی داخلی (مثل /cafe) با Link باز می‌شود و از سایت خارج نمی‌کند.
export default function CafeFab({ label, href }) {
  const pathname = usePathname();
  const url = String(href || '').trim();
  if (!url) return null;
  // داخل خود صفحهٔ کافه، دکمه‌ای که به همان صفحه می‌رود معنی ندارد.
  if (pathname === url) return null;

  const inner = (
    <>
      <Icon name="bookOpen" size={18} />
      <span className="cafe-fab__label">{label || 'کافه کتاب برداشت'}</span>
      <span className="cafe-fab__out" aria-hidden="true">
        <Icon name="arrowUp" size={13} />
      </span>
    </>
  );

  if (url.startsWith('/')) {
    return (
      <Link className="cafe-fab" href={url} aria-label={label || 'کافه کتاب برداشت'}>
        {inner}
      </Link>
    );
  }

  return (
    <a
      className="cafe-fab"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label || 'کافه کتاب برداشت'}
    >
      {inner}
    </a>
  );
}
