// اسکلت بارگذاری پنل: وقتی صفحه‌ای هنوز داده‌اش را نیاورده، کاربر جای خالی نمی‌بیند
// و انتقال بین صفحه‌ها فوری حس می‌شود.
export default function DashboardLoading() {
  return (
    <div style={{ padding: '8px 0' }} aria-busy="true" aria-live="polite">
      <div className="dash-skeleton dash-skeleton--title" />
      <div className="dash-stats" style={{ marginBottom: 18 }}>
        {[0, 1, 2, 3].map((i) => (
          <div className="dash-stat" key={i}>
            <div className="dash-skeleton dash-skeleton--line" style={{ width: '45%' }} />
            <div className="dash-skeleton dash-skeleton--value" />
            <div className="dash-skeleton dash-skeleton--line" style={{ width: '65%' }} />
          </div>
        ))}
      </div>
      <div className="form-shell">
        <div className="dash-skeleton dash-skeleton--line" style={{ width: '30%', marginBottom: 14 }} />
        <div className="dash-skeleton dash-skeleton--block" />
        <div className="dash-skeleton dash-skeleton--block" style={{ width: '80%' }} />
      </div>
    </div>
  );
}
