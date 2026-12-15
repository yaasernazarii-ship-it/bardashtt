import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminSms from '@/components/AdminSms';

export const metadata = { title: 'پیامک‌ها' };

export default async function AdminSmsPage() {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'sms')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="sms" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">پیامک‌ها</h1>
          <p className="dash-head__sub">
            اعتبار و خط ارسال، متن همهٔ پیامک‌های خودکار، ارسال پیامک به یک شماره یا به همهٔ هنرجویان،
            ارسال لینک پرداخت شهریه با انتخاب هنرجو، و تاریخچهٔ ارسال‌ها — همه در یک صفحه.
          </p>
        </div>
        <AdminSms />
      </main>
    </div>
  );
}
