import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminForms from '@/components/AdminForms';

export const metadata = { title: 'فرم‌ساز' };

export default async function AdminFormsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/forms');
  if (!isManager(user)) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="forms" role={user.role} isAdmin isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">فرم‌ساز</h1>
          <p className="dash-head__sub">فرم بسازید، لینک عمومی بگیرید و پاسخ‌ها را همین‌جا ببینید.</p>
        </div>
        <AdminForms />
      </main>
    </div>
  );
}
