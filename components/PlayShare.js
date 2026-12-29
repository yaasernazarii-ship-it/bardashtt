'use client';

import { useState } from 'react';

// کارت اشتراک ۹:۱۶ — بدون عدد، طبق تصمیم رابط: عدد مقایسه و مسابقه می‌سازد.
export default function PlayShare({ band, topAxis, shareText }) {
  const [copied, setCopied] = useState(false);
  const text = [shareText || 'سه صحنه از BARDASHT PLAY را بازی کردم.', band ? `برچسب: ${band}.` : '', topAxis ? `قوی‌ترین محورم ${topAxis} بود.` : '']
    .filter(Boolean)
    .join(' ');

  async function share() {
    const url = typeof window !== 'undefined' ? window.location.origin + '/play' : '';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'BARDASHT PLAY', text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="pl-block">
      <h2 className="pl-block__title">اشتراک‌گذاری نتیجه</h2>
      <div className="pl-share">
        <div className="pl-share-card" aria-hidden="true">
          <span className="pl-share-card__brand">BARDASHT PLAY</span>
          <span className="pl-share-card__band">{band || 'صحنه'}</span>
          <span className="pl-share-card__line">{topAxis ? `قوی‌ترین محور: ${topAxis}` : 'سه صحنه. پانزده تصمیم.'}</span>
          <span className="pl-share-card__mark">bardashtt.com/play</span>
        </div>
        <div>
          <p className="pl-course__text" style={{ marginBottom: 14 }}>
            کارت بدون عدد است؛ چون عدد، مقایسه و مسابقه می‌سازد و این بازی داوری دربارهٔ کسی نیست.
          </p>
          <button type="button" className="pl-cta" style={{ width: 'auto', padding: '12px 22px', minHeight: 46 }} onClick={share}>
            {copied ? 'متن کپی شد' : 'اشتراک‌گذاری'}
          </button>
        </div>
      </div>
    </section>
  );
}
