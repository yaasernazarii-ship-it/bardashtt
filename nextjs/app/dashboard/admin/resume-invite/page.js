import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminResumeInvite from '@/components/AdminResumeInvite';

export const metadata = { title: 'دعوت به ساخت رزومه' };

export default async function AdminResumeInvitePage() {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'resumes')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="resumes" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">دعوت به ساخت رزومه</h1>
          <p className="dash-head__sub">
            به هنرجویانی که حساب کاربری دارند ولی هنوز رزومه‌شان را نساخته‌اند یک پیامک دعوت با لینک صفحهٔ رزومه ارسال کنید.
            هر نفر فقط یک‌بار دعوت می‌شود و کسانی که رزومه دارند یا قبلاً دعوت شده‌اند دوباره پیامک نمی‌گیرند.
          </p>
        </div>
        <AdminResumeInvite />
      </main>
    </div>
  );
}
