import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'BARDASHT PLAY' };

const fa = (n) => String(n ?? 0).toLocaleString('fa-IR');

export default async function AdminPlayPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/play');
  if (!canUsePermission(user, 'play-games')) redirect('/dashboard');

  const [total, completed, partial, active, leads, newLeads, consults, games] = await Promise.all([
    prisma.playAttempt.count(),
    prisma.playAttempt.count({ where: { status: { in: ['completed', 'flagged'] } } }),
    prisma.playAttempt.count({ where: { status: 'partial' } }),
    prisma.playAttempt.count({ where: { status: 'active' } }),
    prisma.playLead.count(),
    prisma.playLead.count({ where: { status: 'new' } }),
    prisma.playLead.count({ where: { consentConsult: true } }),
    prisma.playGame.findMany({ orderBy: [{ sortOrder: 'asc' }], select: { id: true, slug: true, title: true, status: true } }),
  ]);

  const completion = total ? Math.round((completed / total) * 100) : 0;
  const conversion = total ? Math.round((leads / total) * 100) : 0;

  const cards = [
    { label: 'شروع‌ها', value: fa(total), sub: 'همهٔ تلاش‌ها' },
    { label: 'تکمیل‌شده', value: fa(completed), sub: `${fa(completion)}٪ نرخ تکمیل` },
    { label: 'نیمه‌کاره', value: fa(partial), sub: 'کمتر از سه صحنه' },
    { label: 'در حال بازی', value: fa(active), sub: 'نشست فعال' },
    { label: 'سرنخ تازه', value: fa(newLeads), sub: `از ${fa(leads)} سرنخ` },
    { label: 'درخواست مشاوره', value: fa(consults), sub: `${fa(conversion)}٪ تبدیل` },
  ];

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="play-admin" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">BARDASHT PLAY</h1>
          <p className="dash-head__sub">
            شبیه‌ساز تصمیم در صحنه. این‌جا شروع‌ها، تکمیل، تبدیل به سرنخ و وضعیت بازی‌ها را می‌بینید.
          </p>
        </div>

        <div className="dash-stats">
          {cards.map((c) => (
            <div className="dash-stat" key={c.label}>
              <p className="dash-stat__label">{c.label}</p>
              <p style={{ fontSize: '1.6rem', fontWeight: 800, margin: '10px 0 2px' }}>{c.value}</p>
              <p style={{ fontSize: '.76rem', color: 'var(--muted)', margin: 0 }}>{c.sub}</p>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
          <h2 style={{ fontSize: '1.05rem', margin: 0 }}>بازی‌ها</h2>
          {games.map((g) => (
            <div key={g.id} className="dash-stat" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>{g.title}</p>
                <p style={{ margin: '4px 0 0', fontSize: '.8rem', color: 'var(--muted)' }}>/{g.slug} · {g.status === 'published' ? 'منتشرشده' : g.status === 'paused' ? 'متوقف' : g.status === 'archived' ? 'بایگانی' : 'پیش‌نویس'}</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Link href={`/dashboard/admin/play/games/${g.id}`} className="btn btn--outline btn--sm">ویرایش</Link>
                <Link href={`/play/${g.slug}`} className="btn btn--ghost btn--sm" target="_blank">صفحهٔ عمومی</Link>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 24 }}>
          <Link href="/dashboard/admin/play/players" className="btn btn--dark btn--sm">بازیکنان</Link>
          <Link href="/dashboard/admin/play/leads" className="btn btn--dark btn--sm">سرنخ‌ها</Link>
          <Link href="/dashboard/admin/play/analytics" className="btn btn--dark btn--sm">آمار و قیف</Link>
        </div>
      </main>
    </div>
  );
}
