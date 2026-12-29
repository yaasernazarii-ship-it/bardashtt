import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { siteStats } from '@/lib/siteAnalytics';
import DashboardSidebar from '@/components/DashboardSidebar';

export const metadata = { title: 'آمار بازدید سایت' };
export const dynamic = 'force-dynamic';

const RANGES = [
  { days: 7, label: '۷ روز' },
  { days: 30, label: '۳۰ روز' },
  { days: 90, label: '۹۰ روز' },
];

const SOURCE_LABEL = {
  bale: 'بله', eitaa: 'ایتا', rubika: 'روبیکا', instagram: 'اینستاگرام',
  google: 'گوگل و موتورهای جست‌وجو', site: 'داخل سایت', direct: 'ورود مستقیم', other: 'سایر',
};
const DEVICE_LABEL = { mobile: 'موبایل', desktop: 'کامپیوتر', tablet: 'تبلت', unknown: 'نامشخص' };

const fa = (n) => Number(n || 0).toLocaleString('fa-IR');
const dayLabel = (day) => {
  const d = new Date(`${day}T12:00:00`);
  return new Intl.DateTimeFormat('fa-IR', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }).format(d);
};

export default async function AnalyticsPage({ searchParams }) {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/analytics');
  if (!isManager(user)) redirect('/dashboard');

  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp?.days)) ? Number(sp.days) : 30;

  const stats = await siteStats({ days }).catch(() => null);
  if (!stats) {
    return (
      <div className="dash-layout" style={{ background: 'var(--surface)' }}>
        <DashboardSidebar active="analytics" role={user.role} isAdmin isManager={isManager(user)} />
        <main className="main-area">
          <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
            <h1 className="dash-head__title">آمار بازدید سایت</h1>
          </div>
          <p className="fb-empty">خواندن آمار این لحظه ممکن نشد؛ چند لحظه بعد دوباره امتحان کنید.</p>
        </main>
      </div>
    );
  }

  const peak = Math.max(1, ...stats.series.map((d) => d.views));
  const sourceTotal = stats.sources.reduce((sum, s) => sum + Number(s.views || 0), 0) || 1;
  const deviceTotal = stats.devices.reduce((sum, d) => sum + Number(d.views || 0), 0) || 1;

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="analytics" role={user.role} isAdmin isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head an-head">
          <div>
            <h1 className="dash-head__title">آمار بازدید سایت</h1>
            <p className="dash-head__sub">بازدید صفحه‌های عمومی سایت؛ بازدید ربات‌ها، پیش‌نمایش لینک و بازدید خودتان شمرده نمی‌شود.</p>
          </div>
          <div className="an-range" role="group" aria-label="بازهٔ زمانی">
            {RANGES.map((r) => (
              <Link
                key={r.days}
                href={`/dashboard/admin/analytics?days=${r.days}`}
                className={`an-range__btn${r.days === days ? ' is-on' : ''}`}
              >
                {r.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="an-cards">
          <div className="an-card"><span className="an-card__n">{fa(stats.today.views)}</span><span className="an-card__l">بازدید امروز</span></div>
          <div className="an-card"><span className="an-card__n">{fa(stats.today.visitors)}</span><span className="an-card__l">بازدیدکنندهٔ امروز</span></div>
          <div className="an-card"><span className="an-card__n">{fa(stats.totals.views)}</span><span className="an-card__l">بازدید {fa(days)} روز اخیر</span></div>
          <div className="an-card"><span className="an-card__n">{fa(stats.totals.visitors)}</span><span className="an-card__l">بازدیدکنندهٔ یکتا</span></div>
        </div>

        <section className="an-panel">
          <h2 className="an-panel__title">بازدید روزانه</h2>
          {stats.totals.views === 0 ? (
            <p className="fb-empty">هنوز بازدیدی ثبت نشده است؛ آمار از این پس جمع می‌شود.</p>
          ) : (
            <>
              <div className="an-chart" role="img" aria-label="نمودار بازدید روزانه">
                {stats.series.map((d) => (
                  <span key={d.day} className="an-chart__col">
                    <span
                      className="an-chart__bar"
                      style={{ height: `${Math.max(3, Math.round((d.views / peak) * 100))}%` }}
                      title={`${dayLabel(d.day)} — ${fa(d.views)} بازدید، ${fa(d.visitors)} نفر`}
                    />
                  </span>
                ))}
              </div>
              <div className="an-chart__axis">
                <span>{dayLabel(stats.series[0]?.day)}</span>
                <span>{dayLabel(stats.series[stats.series.length - 1]?.day)}</span>
              </div>
            </>
          )}
        </section>

        <div className="an-grid">
          <section className="an-panel">
            <h2 className="an-panel__title">پربازدیدترین صفحات</h2>
            {stats.pages.length === 0 ? (
              <p className="fb-empty">داده‌ای نیست.</p>
            ) : (
              <table className="an-table">
                <thead><tr><th>صفحه</th><th>بازدید</th><th>نفر</th></tr></thead>
                <tbody>
                  {stats.pages.map((p) => (
                    <tr key={p.path}>
                      <td dir="ltr" className="an-table__path">{p.path}</td>
                      <td>{fa(p.views)}</td>
                      <td>{fa(p.visitors)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="an-panel">
            <h2 className="an-panel__title">منبع ورود</h2>
            {stats.sources.length === 0 ? (
              <p className="fb-empty">داده‌ای نیست.</p>
            ) : (
              <ul className="an-bars">
                {stats.sources.map((s) => (
                  <li key={s.source}>
                    <span className="an-bars__row">
                      <span>{SOURCE_LABEL[s.source] || s.source}</span>
                      <span className="an-bars__n">{fa(s.views)}</span>
                    </span>
                    <span className="an-bars__track">
                      <span className="an-bars__fill" style={{ width: `${Math.round((Number(s.views) / sourceTotal) * 100)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <h2 className="an-panel__title an-panel__title--gap">دستگاه</h2>
            <ul className="an-bars">
              {stats.devices.map((d) => (
                <li key={d.device}>
                  <span className="an-bars__row">
                    <span>{DEVICE_LABEL[d.device] || d.device}</span>
                    <span className="an-bars__n">{fa(d.views)}</span>
                  </span>
                  <span className="an-bars__track">
                    <span className="an-bars__fill" style={{ width: `${Math.round((Number(d.views) / deviceTotal) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p className="an-note">
          هر بازدید یک بار شمرده می‌شود؛ بازفرض صفحه یا بازگشت با دکمهٔ «عقب» بازدید تازه نیست.
          نشانی صفحات پویا (خبر، مجله، رزومه و فرم) به شکل <span dir="ltr">/news/*</span> خلاصه می‌شود.
        </p>
      </main>
    </div>
  );
}
