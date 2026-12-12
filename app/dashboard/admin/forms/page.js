import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import AdminForms from '@/components/AdminForms';
import { formViewStats } from '@/lib/formViews';

export const metadata = { title: 'فرم‌ساز' };
export const dynamic = 'force-dynamic';

export default async function AdminFormsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/auth?next=/dashboard/admin/forms');
  if (!isManager(user)) redirect('/dashboard');

  // فهرست در سرور خوانده می‌شود تا حتی پیش از اجرای جاوااسکریپت هم فرم‌ها و
  // شمار پاسخ‌ها دیده شوند.
  const rows = await prisma.form.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 200,
    select: { id: true, slug: true, title: true, status: true, updatedAt: true, _count: { select: { responses: true } } },
  }).catch(() => []);

  // آمار بازدید (کل، یکتا، امروز) برای همهٔ فرم‌ها در یک کوئری.
  const stats = await formViewStats(rows.map((f) => f.id));

  const initialForms = rows.map((f) => ({
    id: f.id,
    slug: f.slug,
    title: f.title,
    status: f.status,
    updatedAt: f.updatedAt.toISOString(),
    responses: f._count.responses,
    views: stats.get(f.id)?.views || 0,
    visitors: stats.get(f.id)?.visitors || 0,
    viewsToday: stats.get(f.id)?.today || 0,
  }));

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="forms" role={user.role} isAdmin isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">فرم‌ساز</h1>
          <p className="dash-head__sub">فرم بسازید، لینک عمومی بگیرید و پاسخ‌ها را همین‌جا ببینید.</p>
        </div>
        <AdminForms initialForms={initialForms} />
      </main>
    </div>
  );
}
