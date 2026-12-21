import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminCooperation from '@/components/AdminCooperation';

export const metadata = { title: 'درخواست‌های همکاری' };

export default async function AdminCooperationPage() {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'support')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="cooperation" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">درخواست‌های همکاری</h1>
          <p className="dash-head__sub">
            درخواست‌های فرم «همکاری» صفحهٔ برداشت سینمای پارس، با نام، موبایل، ایمیل و موضوع جدا — تازه‌ها را
            ببینید، تماس بگیرید و پس از پیگیری «بررسی شد» بزنید.
          </p>
        </div>
        <AdminCooperation />
      </main>
    </div>
  );
}
