import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminPlayGames from '@/components/AdminPlayGames';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'بازی‌های BARDASHT PLAY' };

export default async function AdminPlayGamesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/play/games');
  if (!canUsePermission(user, 'play-games')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="play-games" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">بازی‌ها و نسخه‌ها</h1>
          <p className="dash-head__sub">
            هر انتشار یک نسخهٔ تغییرناپذیر می‌سازد؛ تلاش‌های قبلی به نسخهٔ خودشان قفل می‌مانند و ویرایش بعدی گزارش قدیمی را عوض نمی‌کند.
          </p>
        </div>
        <AdminPlayGames />
      </main>
    </div>
  );
}
