import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminPlayLeads from '@/components/AdminPlayLeads';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'سرنخ‌های BARDASHT PLAY' };

export default async function AdminPlayLeadsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/play/leads');
  if (!canUsePermission(user, 'play-leads')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="play-leads" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">سرنخ‌ها</h1>
          <p className="dash-head__sub">
            فقط کسانی که خودشان شماره داده‌اند. هر رضایت جدا ثبت شده است؛ خروجی CSV در گزارش تغییرات با نام شما ثبت می‌شود.
          </p>
        </div>
        <AdminPlayLeads />
      </main>
    </div>
  );
}
