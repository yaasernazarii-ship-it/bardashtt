'use client';

// مرز خطای مسیرها: اگر یک صفحه در رندر خطا داد، کاربر صفحهٔ فارسی با دکمهٔ
// «تلاش دوباره» می‌بیند، نه صفحهٔ سفید. قبلاً هیچ error.js ای وجود نداشت و
// Next.js می‌کوشت /500 را رندر کند که در این پروژه وجود ندارد (ENOENT).
export default function Error({ error, reset }) {
  return (
    <main
      dir="rtl"
      style={{
        minHeight: '60svh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '48px 20px', fontFamily: 'var(--font-vazirmatn), system-ui, sans-serif',
      }}
    >
      <div style={{ maxWidth: 520, textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--dark)', margin: '0 0 10px' }}>
          مشکلی در نمایش این صفحه پیش آمد
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: '.95rem', lineHeight: 2, margin: '0 0 22px' }}>
          صفحه را دوباره امتحان کنید. اگر باز هم ادامه داشت، چند لحظه بعد سر بزنید.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              background: 'var(--dark)', color: '#fff', border: 'none', cursor: 'pointer',
              padding: '12px 26px', borderRadius: 100, fontWeight: 700, fontSize: '.9rem', fontFamily: 'inherit',
            }}
          >
            تلاش دوباره
          </button>
          <a
            href="/"
            style={{
              background: '#fff', color: 'var(--dark)', textDecoration: 'none', border: '1.5px solid var(--border)',
              padding: '12px 26px', borderRadius: 100, fontWeight: 700, fontSize: '.9rem',
            }}
          >
            صفحهٔ اصلی
          </a>
        </div>
      </div>
    </main>
  );
}
