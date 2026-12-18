'use client';

// مرز خطای سراسری: وقتی خودِ چیدمان ریشه خطا بدهد (مثلاً خطا در خواندن محتوا
// در layout)، این جایگزین می‌شود. چون globals.css ممکن است بارگذاری نشده باشد،
// رنگ‌ها عمداً مستقیم نوشته شده‌اند و به هیچ فایل یا متغیری وابسته نیست.
export default function GlobalError({ error, reset }) {
  return (
    <html lang="fa" dir="rtl">
      <body style={{ margin: 0, fontFamily: 'Tahoma, system-ui, sans-serif', background: '#F7FBFB' }}>
        <main
          style={{
            minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '48px 20px', textAlign: 'center',
          }}
        >
          <div style={{ maxWidth: 520 }}>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1B1B1B', margin: '0 0 10px' }}>
              سایت موقتاً در دسترس نیست
            </h1>
            <p style={{ color: '#6F6F6F', fontSize: '.95rem', lineHeight: 2, margin: '0 0 22px' }}>
              چند لحظه صبر کنید و صفحه را دوباره باز کنید. اگر ادامه داشت، از راه‌های تماس در پایین سایت با ما در ارتباط باشید.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                background: '#1B1B1B', color: '#fff', border: 'none', cursor: 'pointer',
                padding: '12px 26px', borderRadius: 100, fontWeight: 700, fontSize: '.9rem', fontFamily: 'inherit',
              }}
            >
              تلاش دوباره
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
