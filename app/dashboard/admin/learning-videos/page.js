import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminLearningVideos from '@/components/AdminLearningVideos';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ویدئوهای آموزشی کوتاه' };

export default async function AdminLearningVideosPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/learning-videos');
  if (!isManager(user)) redirect('/dashboard');

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="learning-videos" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">ویدئوهای آموزشی کوتاه</h1>
          <p className="dash-head__sub">
            ویدئوهای کوتاه عمودی صفحهٔ «دوره‌های غیرحضوری» (نسبت ۹:۱۶، مثل ریلز). عنوان در سایت دیده می‌شود و کپشن فقط همراه انتشار در کانال‌ها می‌رود.
          </p>
        </div>
        <AdminLearningVideos />
      </main>
    </div>
  );
}
