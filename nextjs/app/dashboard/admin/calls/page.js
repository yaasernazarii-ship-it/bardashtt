import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminCalls from '@/components/AdminCalls';

export const metadata = { title: 'تماس‌ها (تلفن گویا)' };

export default async function AdminCallsPage() {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'calls')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="calls" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">تماس‌ها (تلفن گویا)</h1>
          <p className="dash-head__sub">
            اتصال سامانهٔ تلفن گویای تلفنچی به سایت: تماس‌های ورودی و خروجی وصل‌شده به کاربران، ثبت‌نام‌ها و پاسخ‌های فرم پیدا می‌شوند
            و می‌توانید از همین صفحه تماس سریع بگیرید.
          </p>
        </div>
        <AdminCalls />
      </main>
    </div>
  );
}
