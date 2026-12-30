import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import ContentCalendar from '@/components/ContentCalendar';

export const metadata = { title: 'تقویم محتوای شبکه‌های اجتماعی' };

export default async function AdminContentCalendarPage() {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'content-calendar')) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="content-calendar" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">تقویم محتوای شبکه‌های اجتماعی</h1>
          <p className="dash-head__sub">
            پلنر ماهانهٔ محتوای اینستاگرام و شبکه‌های دیگر: ایده‌ها را روزبه‌روز بچین، مسئول هر محتوا را مشخص کن و اهداف با مأموریت، مسئولیت‌ها و تیک تحقق را دنبال کن.
          </p>
        </div>
        <ContentCalendar />
      </main>
    </div>
  );
}
