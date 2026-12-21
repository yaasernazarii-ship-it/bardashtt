import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminPlayPlayers from '@/components/AdminPlayPlayers';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'بازیکنان BARDASHT PLAY' };

export default async function AdminPlayPlayersPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/play/players');
  if (!canUsePermission(user, 'play-players')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="play-players" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">بازیکنان</h1>
          <p className="dash-head__sub">سوابق اجراها؛ بدون شماره و بدون هویت — بازی عمداً کسی را ردیابی نمی‌کند.</p>
        </div>
        <AdminPlayPlayers />
      </main>
    </div>
  );
}
