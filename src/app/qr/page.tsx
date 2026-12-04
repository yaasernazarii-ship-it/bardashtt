'use client'

import { useEffect } from 'react'
import './qr.css'

// کارت چاپی QR منوی دیجیتال. این صفحه عمداً هدر و فوتر سایت را ندارد
// تا خروجی چاپ فقط خودِ کارت باشد.
export default function QrCardPage() {
  const url = 'https://www.bardashtt.com/cafe/menu'

  useEffect(() => {
    document.title = 'کارت QR منو — کافه کتاب برداشت'
  }, [])

  return (
    <main className="qr-page">
      <div className="qr-toolbar">
        <p>برای چاپ، دکمهٔ زیر را بزنید یا <kbd>Ctrl</kbd> + <kbd>P</kbd> را بگیرید.</p>
        <button type="button" onClick={() => window.print()}>چاپ کارت</button>
      </div>

      <article className="qr-card">
        <header className="qr-card__head">
          <p className="qr-card__brand">کافه‌کتاب برداشت</p>
          <h1 className="qr-card__title">منوی دیجیتال</h1>
        </header>

        <div className="qr-card__code">
          <img src="/cafe/images/menu-qr.svg" alt="کد QR منوی دیجیتال کافه کتاب برداشت" width={640} height={640} />
        </div>

        <p className="qr-card__hint">دوربین گوشی را به کد بگیرید</p>
        <p className="qr-card__url" dir="ltr">{url}</p>

        <footer className="qr-card__foot">
          <span>قهوه · کتاب · گفتگو</span>
          <span>ساری، بلوار طالقانی</span>
        </footer>
      </article>

      <div className="qr-toolbar qr-toolbar--bottom">
        <a href="/cafe/menu">دیدن منو</a>
        <a href="/cafe/images/menu-qr.png" download="menu-qr.png">دانلود تصویر PNG</a>
        <a href="/cafe/images/menu-qr.svg" download="menu-qr.svg">دانلود SVG</a>
      </div>
    </main>
  )
}
