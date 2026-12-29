'use client';

import { useEffect, useRef, useState } from 'react';

// صفحهٔ قوانین عکس و اتود رزومه.
// هر بار که هنرجو صفحهٔ رزومه را باز می‌کند، دو ثانیه بعد این لایه بالا می‌آید و
// تا زدن دکمهٔ پذیرش بسته نمی‌شود. متن از رجیستری محتوا می‌آید و در پنل
// («متن‌های سایت» ← «قوانین عکس و اتود رزومه») قابل ویرایش است.
//
// قالب متن: هر خط یک بند؛ خطی که با «## » شروع شود عنوان بخش است؛
// متن داخل **...** پررنگ نمایش داده می‌شود.
function renderLine(line, index) {
  const trimmed = line.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('## ')) {
    return <h3 key={index} className="rz-rules__section">{trimmed.slice(3)}</h3>;
  }

  const bold = trimmed.match(/^\*\*(.+)\*\*$/);
  if (bold) {
    return <p key={index} className="rz-rules__term">{bold[1]}</p>;
  }

  // پررنگ درون‌خطی
  const parts = trimmed.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <p key={index} className="rz-rules__text">
      {parts.map((part, i) => (
        part.startsWith('**') && part.endsWith('**')
          ? <strong key={i}>{part.slice(2, -2)}</strong>
          : <span key={i}>{part}</span>
      ))}
    </p>
  );
}

export default function ResumeRules({ heading, intro, accept, body }) {
  const [visible, setVisible] = useState(false);
  const closeRef = useRef(null);

  // دو ثانیه تأخیر تا صفحه اول بارگذاری شود و بعد قوانین بیاید.
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  // تا پذیرش، اسکرول صفحهٔ زیرین قفل می‌ماند.
  useEffect(() => {
    if (!visible) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.body.style.overflow = previous; };
  }, [visible]);

  // بستن با Escape هم ممکن باشد، ولی فقط با زدن دکمه وضعیت پذیرش ثبت می‌شود.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e) => { if (e.key === 'Escape') setVisible(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  if (!visible) return null;

  const lines = String(body || '').split('\n');

  return (
    <div className="rz-rules" role="dialog" aria-modal="true" aria-labelledby="rz-rules-title">
      <div className="rz-rules__panel">
        <div className="rz-rules__head">
          <h2 id="rz-rules-title" className="rz-rules__title">{heading}</h2>
          {intro ? <p className="rz-rules__intro">{intro}</p> : null}
        </div>
        <div className="rz-rules__body">
          {lines.map((line, i) => renderLine(line, i))}
        </div>
        <div className="rz-rules__foot">
          <button
            ref={closeRef}
            type="button"
            className="btn btn--dark"
            onClick={() => setVisible(false)}
          >
            {accept}
          </button>
        </div>
      </div>
    </div>
  );
}
