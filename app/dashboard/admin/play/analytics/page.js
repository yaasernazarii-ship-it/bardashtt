import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminPlayAnalytics from '@/components/AdminPlayAnalytics';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'آمار BARDASHT PLAY' };

export default async function AdminPlayAnalyticsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/play/analytics');
  if (!canUsePermission(user, 'play-reports')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="play-analytics" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">آمار و قیف</h1>
          <p className="dash-head__sub">از شروع تا گزارش و سرنخ؛ و ریزش در هر لحظه — تا معلوم شود کدام لحظه بازیکن را نگه می‌دارد و کدام نه.</p>
        </div>
        <AdminPlayAnalytics />
      </main>
    </div>
  );
}
