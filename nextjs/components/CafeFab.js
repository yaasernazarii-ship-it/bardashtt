'use client';

import Icon from './Icon';

// دکمهٔ شناور «کافه کتاب برداشت» — دقیقاً بالای دکمهٔ پشتیبانی می‌نشیند
// تا زیرمجموعهٔ خانواده برداشت کنار پشتیبانی در دسترس باشد.
// متن و نشانی از پنل مدیریت و محتوا می‌آید؛ نشانی خالی یعنی دکمه پنهان شود.
export default function CafeFab({ label, href }) {
  const url = String(href || '').trim();
  if (!url) return null;

  return (
    <a
      className="cafe-fab"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label || 'کافه کتاب برداشت'}
    >
      <Icon name="bookOpen" size={18} />
      <span className="cafe-fab__label">{label || 'کافه کتاب برداشت'}</span>
      <span className="cafe-fab__out" aria-hidden="true">
        <Icon name="arrowUp" size={13} />
      </span>
    </a>
  );
}
