import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import FormResponses from '@/components/FormResponses';

export const metadata = { title: 'پاسخ‌های فرم' };
export const dynamic = 'force-dynamic';

// صفحهٔ پاسخ‌ها عمداً سروری است: داده مستقیم از دیتابیس خوانده و رندر می‌شود،
// پس حتی اگر جاوااسکریپت کلاینت لود نشود، مدیر پاسخ‌ها را می‌بیند.
export default async function FormResponsesPage({ params }) {
  const user = await getSessionUser();
  const { id } = await params;
  if (!user) redirect(`/auth?next=/dashboard/admin/forms/${id}/responses`);
  if (!isManager(user)) redirect('/dashboard');

  const form = await prisma.form.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true, status: true, fields: true },
  }).catch(() => null);
  if (!form) notFound();

  const rows = await prisma.formResponse.findMany({
    where: { formId: id },
    orderBy: { createdAt: 'desc' },
    take: 2000,
  });

  const fields = Array.isArray(form.fields) ? form.fields : [];
  const responses = rows.map((r) => ({
    id: r.id,
    data: r.data && typeof r.data === 'object' ? r.data : {},
    isRead: r.isRead,
    paymentStatus: r.paymentStatus,
    paymentAmount: r.paymentAmount,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="forms" role={user.role} isAdmin isManager={isManager(user)} />
      <main className="main-area">
        <div className="fb-head">
          <div>
            <h1 className="dash-head__title">پاسخ‌های {form.title}</h1>
            <p className="dash-head__sub">
              <span className={`fb-badge fb-badge--${form.status}`}>{form.status === 'published' ? 'منتشرشده' : form.status === 'closed' ? 'بسته' : 'پیش‌نویس'}</span>
              <span dir="ltr" className="fb-head__url">/f/{form.slug}</span>
            </p>
          </div>
          <div className="fb-head__actions">
            <Link href={`/dashboard/admin/forms/${form.id}`} className="fb-btn fb-btn--ghost">ویرایش فرم</Link>
            <a className="fb-btn fb-btn--ghost" href={`/api/admin/forms/${form.id}/responses?format=csv`}>خروجی اکسل</a>
            {form.status === 'published' ? (
              <a href={`/f/${form.slug}`} target="_blank" rel="noopener noreferrer" className="fb-btn fb-btn--ghost">دیدن فرم</a>
            ) : null}
          </div>
        </div>

        <FormResponses formId={form.id} fields={fields} responses={responses} />
      </main>
    </div>
  );
}
