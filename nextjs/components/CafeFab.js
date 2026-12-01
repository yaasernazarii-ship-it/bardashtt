'use client';

import { usePathname } from 'next/navigation';
import Icon from './Icon';

// دکمهٔ شناور «کافه کتاب برداشت» — بالای دکمهٔ پشتیبانی.
// متن و نشانی از پنل مدیریت و محتوا می‌آید؛ نشانی خالی یعنی دکمه پنهان شود.
//
// عمداً از <a> ساده استفاده می‌کند و نه Link: مسیر /cafe توسط اپ مستقل کافه
// سرو می‌شود، نه همین اپ. اگر Link استفاده شود، روتر Next تلاش می‌کند صفحه را
// از همین اپ بارگذاری کند و خطای ۵۰۰ می‌دهد؛ با <a> مرورگر یک بارگذاری کامل
// انجام می‌دهد و درخواست به همان اپ کافه می‌رسد.
export default function CafeFab({ label, href }) {
  const pathname = usePathname();
  const url = String(href || '').trim();
  if (!url) return null;
  // داخل خود صفحهٔ کافه، دکمه‌ای که به همان صفحه می‌رود معنی ندارد.
  if (pathname === url || pathname.startsWith(`${url}/`)) return null;

  const external = !url.startsWith('/');

  return (
    <a
      className="cafe-fab"
      href={url}
      aria-label={label || 'کافه کتاب برداشت'}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      <Icon name="bookOpen" size={18} />
      <span className="cafe-fab__label">{label || 'کافه کتاب برداشت'}</span>
      <span className="cafe-fab__out" aria-hidden="true">
        <Icon name="arrowUp" size={13} />
      </span>
    </a>
  );
}
