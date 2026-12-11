import Link from 'next/link';

// صفحهٔ پیش‌نمایش پالت رنگی — موقت و خارج از نقشهٔ سایت.
// هر پنل فقط متغیرهای CSS را عوض می‌کند و همان کلاس‌های واقعی سایت را نشان
// می‌دهد؛ پس تفاوت دو پنل دقیقاً همان تفاوتی است که در سایت دیده می‌شود.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'پیش‌نمایش پالت رنگی',
  robots: { index: false, follow: false },
};

const CURRENT = {
  '--bg': '#FFFFFF',
  '--surface': '#F7FBFB',
  '--dark': '#1B1B1B',
  '--body': '#2B2B2B',
  '--muted': '#6F6F6F',
  '--light': '#ADADAD',
  '--gold': '#FFD700',
  '--wine': '#1B1B1B',
  '--border': '#E7E7E7',
};

const PROPOSED = {
  '--bg': '#FFFFFF',
  '--surface': '#FAF6F2',
  '--dark': '#1A1416',
  '--body': '#2A2325',
  '--muted': '#6B605B',
  '--light': '#A99C95',
  '--gold': '#FFD700',
  '--wine': '#762D3D',
  '--border': '#EDE6DF',
};

function Panel({ title, note, vars, accent }) {
  return (
    <section className="pp-panel" style={vars}>
      <header className="pp-panel__head" style={{ borderColor: accent }}>
        <h2>{title}</h2>
        <p>{note}</p>
      </header>

      {/* نوار بالای سایت */}
      <div className="pp-nav">
        <span className="pp-nav__logo">خانواده برداشت</span>
        <nav className="pp-nav__links"><span>خانه</span><span>دوره‌ها</span><span>بازیگران</span><span>درباره ما</span></nav>
        <span className="pp-nav__cta">ثبت‌نام رایگان</span>
      </div>

      {/* متن و دکمه */}
      <div className="pp-block">
        <span className="pp-eyebrow">مسیر آموزشی</span>
        <h3 className="subheading">از علاقه تا تجربهٔ واقعی بازیگری</h3>
        <p className="body-lg" style={{ marginTop: 8 }}>
          آموزش در خانواده برداشت فقط به حضور در کلاس محدود نیست؛ هنرجو در یک مسیر
          مرحله‌به‌مرحله با تمرین، بازخورد و کار جلوی دوربین رشد می‌کند.
        </p>
        <div className="pp-actions">
          <span className="btn btn--gold">ثبت‌نام رایگان</span>
          <span className="btn btn--outline">مشاهدهٔ دوره‌ها</span>
          <span className="btn btn--dark">دکمهٔ تیره</span>
        </div>
      </div>

      {/* کارت‌ها */}
      <div className="pp-cards">
        <article className="content-card">
          <h4>آموزش پایه</h4>
          <p>شناخت بدن، بیان، تمرکز و اصول حضور در صحنه و مقابل دوربین.</p>
        </article>
        <article className="content-card">
          <h4>ارزیابی و گواهینامه</h4>
          <p>بررسی شرایط آموزشی و آزمون پایانی برای هنرجویانی که مسیر را کامل می‌کنند.</p>
        </article>
      </div>

      {/* فرم و برچسب */}
      <div className="pp-block">
        <label className="form-group" style={{ display: 'block' }}>
          <span className="form-label">نام و نام خانوادگی</span>
          <span className="form-input pp-input">مثلاً: سارا محمدی</span>
        </label>
        <div className="pp-tags">
          <span className="su-tag su-tag--ok">تأییدشده</span>
          <span className="su-tag su-tag--pending">در انتظار بررسی</span>
          <span className="su-tag su-tag--rejected">ردشده</span>
          <span className="su-tag su-tag--muted">منتشرنشده</span>
        </div>
      </div>

      {/* فوتر */}
      <div className="pp-foot">
        <span>خانواده برداشت — آموزشگاه بازیگری</span>
        <span className="pp-foot__muted">© تمامی حقوق محفوظ است.</span>
      </div>
    </section>
  );
}

export default function PalettePreviewPage() {
  return (
    <div dir="rtl" className="pp-page">
      <style>{`
        .pp-page { min-height: 100vh; background: #F4F2F0; padding: 28px 16px 60px; font-family: var(--font-vazirmatn), system-ui, sans-serif; }
        .pp-intro { max-width: 1180px; margin: 0 auto 26px; }
        .pp-intro h1 { margin: 0 0 8px; font-size: clamp(1.3rem, 2.6vw, 1.8rem); font-weight: 900; color: #1A1416; }
        .pp-intro p { margin: 0; font-size: .88rem; line-height: 1.95; color: #5c534f; }
        .pp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; max-width: 1180px; margin-inline: auto; }
        .pp-panel { background: var(--bg); border: 1px solid #E4DED8; border-radius: 18px; overflow: hidden; }
        .pp-panel__head { padding: 16px 20px; border-bottom: 3px solid; background: #fff; }
        .pp-panel__head h2 { margin: 0 0 4px; font-size: 1rem; font-weight: 900; color: var(--dark); }
        .pp-panel__head p { margin: 0; font-size: .76rem; color: var(--muted); }
        .pp-nav { display: flex; align-items: center; gap: 14px; padding: 12px 18px; background: var(--dark); color: #fff; font-size: .74rem; }
        .pp-nav__logo { font-weight: 900; color: var(--gold); }
        .pp-nav__links { display: flex; gap: 12px; color: rgba(255,255,255,.7); }
        .pp-nav__cta { margin-inline-start: auto; padding: 5px 12px; border-radius: 99px; background: var(--gold); color: var(--dark); font-weight: 800; }
        .pp-block { padding: 20px; }
        .pp-eyebrow { display: inline-block; margin-bottom: 8px; font-size: .7rem; font-weight: 800; letter-spacing: .05em; color: var(--wine); }
        .pp-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
        .pp-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 0 20px 20px; }
        .pp-cards h4 { margin: 0 0 6px; font-size: .9rem; font-weight: 850; color: var(--dark); }
        .pp-cards p { margin: 0; font-size: .78rem; line-height: 1.9; color: var(--muted); }
        .pp-input { display: block; color: var(--muted); }
        .pp-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
        .pp-foot { display: flex; justify-content: space-between; gap: 10px; padding: 14px 20px; background: var(--surface); border-top: 1px solid var(--border); font-size: .72rem; color: var(--muted); }
        .pp-foot__muted { color: var(--light); }
        .pp-note { max-width: 1180px; margin: 26px auto 0; padding: 18px 20px; background: #fff; border: 1px solid #E4DED8; border-radius: 16px; }
        .pp-note h2 { margin: 0 0 10px; font-size: .95rem; font-weight: 900; color: #1A1416; }
        .pp-note table { width: 100%; border-collapse: collapse; font-size: .78rem; }
        .pp-note th, .pp-note td { padding: 7px 8px; text-align: start; border-bottom: 1px solid #EDE6DF; }
        .pp-note th { color: #6B605B; font-weight: 800; }
        .pp-swatch { display: inline-block; width: 14px; height: 14px; border-radius: 4px; vertical-align: -2px; margin-inline-end: 6px; border: 1px solid rgba(0,0,0,.12); }
        @media (max-width: 860px) { .pp-grid { grid-template-columns: 1fr; } .pp-cards { grid-template-columns: 1fr; } }
      `}</style>

      <div className="pp-intro">
        <h1>پیش‌نمایش پالت رنگی — مرحلهٔ ۱</h1>
        <p>
          دو پنل زیر با همان کلاس‌های واقعی سایت ساخته شده‌اند؛ تنها تفاوت، متغیرهای رنگ است.
          سمت راست پالت فعلی و سمت چپ پالت پیشنهادی است.
        </p>
      </div>

      <div className="pp-grid">
        <Panel
          title="پیشنهادی — گرم و برنزی"
          note="لایه‌ها کرم، حاشیه‌ها گرم، شرابی واقعی، مشکیِ گرم"
          vars={PROPOSED}
          accent="#762D3D"
        />
        <Panel
          title="فعلی — سرد و خنثی"
          note="لایه‌ها فیروزه‌ای سرد، حاشیه‌ها خاکستری، بدون لهجهٔ شرابی"
          vars={CURRENT}
          accent="#1B1B1B"
        />
      </div>

      <div className="pp-note">
        <h2>تغییرهای پیشنهادی</h2>
        <table>
          <thead><tr><th>متغیر</th><th>فعلی</th><th>پیشنهادی</th><th>کاربرد</th></tr></thead>
          <tbody>
            <tr><td>surface</td><td><span className="pp-swatch" style={{ background: '#F7FBFB' }} />#F7FBFB</td><td><span className="pp-swatch" style={{ background: '#FAF6F2' }} />#FAF6F2</td><td>پس‌زمینهٔ کارت‌ها و بخش‌های دوم</td></tr>
            <tr><td>border</td><td><span className="pp-swatch" style={{ background: '#E7E7E7' }} />#E7E7E7</td><td><span className="pp-swatch" style={{ background: '#EDE6DF' }} />#EDE6DF</td><td>خط و حاشیه</td></tr>
            <tr><td>dark</td><td><span className="pp-swatch" style={{ background: '#1B1B1B' }} />#1B1B1B</td><td><span className="pp-swatch" style={{ background: '#1A1416' }} />#1A1416</td><td>تیترها، نوار بالا، دکمهٔ تیره</td></tr>
            <tr><td>muted</td><td><span className="pp-swatch" style={{ background: '#6F6F6F' }} />#6F6F6F</td><td><span className="pp-swatch" style={{ background: '#6B605B' }} />#6B605B</td><td>متن کم‌رنگ</td></tr>
            <tr><td>wine</td><td><span className="pp-swatch" style={{ background: '#1B1B1B' }} />#1B1B1B</td><td><span className="pp-swatch" style={{ background: '#762D3D' }} />#762D3D</td><td>لهجهٔ تازه برای برچسب و تیتر کوچک</td></tr>
          </tbody>
        </table>
        <p style={{ margin: '12px 0 0', fontSize: '.78rem', lineHeight: 1.9, color: '#5c534f' }}>
          طلایی اصلی <strong>#FFD700</strong> دست‌نخورده می‌ماند تا دکمه‌های اصلی همان انرژی را داشته باشند.
          رنگ‌های وضعیت (سبز، قرمز، نارنجی) هم دست نمی‌خورند.
        </p>
      </div>

      <p style={{ maxWidth: 1180, margin: '18px auto 0', fontSize: '.78rem', color: '#5c534f' }}>
        این صفحهٔ پیش‌نمایش موقت است و پس از تصمیم شما حذف می‌شود. <Link href="/">بازگشت به سایت</Link>
      </p>
    </div>
  );
}
