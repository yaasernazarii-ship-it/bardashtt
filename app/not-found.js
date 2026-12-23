import Link from 'next/link';

// صفحهٔ ۴۰۴ سایت. قبلاً هر آدرس ناموجود یک بدنهٔ ۹ بایتی بی‌متن برمی‌گرداند؛
// حالا بازدیدکنندهٔ گم‌شده یک صفحهٔ فارسی با مسیر بازگشت می‌بیند.
// عمداً به هیچ دادهٔ دیتابیس وابسته نیست تا خودش هرگز شکست نخورد.
export const metadata = { title: 'صفحه پیدا نشد' };

export default function NotFound() {
  return (
    <main
      dir="rtl"
      style={{
        minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '32px 20px', background: 'var(--surface)', fontFamily: 'var(--font-vazirmatn), system-ui, sans-serif',
      }}
    >
      <div style={{ maxWidth: 520, textAlign: 'center' }}>
        <div style={{ fontSize: 'clamp(3.5rem, 12vw, 6rem)', fontWeight: 900, color: 'var(--dark)', lineHeight: 1 }}>
          ۴۰۴
        </div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--dark)', margin: '18px 0 10px' }}>
          این صفحه پیدا نشد
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: '.95rem', lineHeight: 2, margin: '0 0 24px' }}>
          ممکن است نشانی تغییر کرده باشد یا لینک اشتباه تایپ شده باشد.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link
            href="/"
            style={{
              background: 'var(--dark)', color: '#fff', textDecoration: 'none',
              padding: '12px 26px', borderRadius: 100, fontWeight: 700, fontSize: '.9rem',
            }}
          >
            بازگشت به صفحهٔ اصلی
          </Link>
          <Link
            href="/courses"
            style={{
              background: '#fff', color: 'var(--dark)', textDecoration: 'none', border: '1.5px solid var(--border)',
              padding: '12px 26px', borderRadius: 100, fontWeight: 700, fontSize: '.9rem',
            }}
          >
            دیدن دوره‌ها
          </Link>
        </div>
      </div>
    </main>
  );
}
