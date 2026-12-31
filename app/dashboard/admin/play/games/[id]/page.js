import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminPlayEditor from '@/components/AdminPlayEditor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ویرایش بازی' };

export default async function AdminPlayEditorPage({ params }) {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/play/games');
  if (!canUsePermission(user, 'play-games')) redirect('/dashboard');
  const { id } = await params;

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="play-games" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">ویرایش بازی</h1>
          <p className="dash-head__sub">
            متن‌ها، گزینه‌ها، امتیازها و واکنش‌ها را همین‌جا ویرایش کنید. تا وقتی منتشر نکنید، صفحهٔ عمومی همان نسخهٔ قبلی را نشان می‌دهد.
          </p>
        </div>
        <AdminPlayEditor id={id} />
      </main>
    </div>
  );
}
