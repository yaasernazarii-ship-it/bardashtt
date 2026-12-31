import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import LettersReports from '@/components/LettersReports';
import Icon from '@/components/Icon';

export const metadata = { title: 'گزارش‌های نامه‌نگاری' };

export default async function LettersReportsPage() {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'letters')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="letters" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <div className="letters-detail__title">
            <Link href="/dashboard/admin/letters" className="letters-back">
              <Icon name="arrowLeft" size={14} /> فهرست نامه‌ها
            </Link>
            <h1 className="dash-head__title">گزارش‌های نامه‌نگاری</h1>
          </div>
          <p className="dash-head__sub">
            آمار نامه‌های وارده، صادره و داخلی، وضعیت گردش کار، بار کاری واحدها و خروجی CSV.
          </p>
        </div>
        <LettersReports />
      </main>
    </div>
  );
}
