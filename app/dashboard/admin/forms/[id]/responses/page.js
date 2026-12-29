import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import FormResponses from '@/components/FormResponses';
import { formViewStats, formViewDaily } from '@/lib/formViews';
import { callSummary } from '@/lib/formCalls';

export const metadata = { title: 'پاسخ‌های فرم' };
export const dynamic = 'force-dynamic';

// صفحهٔ پاسخ‌ها عمداً سروری است: داده مستقیم از دیتابیس خوانده و رندر می‌شود،
// پس حتی اگر جاوااسکریپت کلاینت لود نشود، مدیر پاسخ‌ها را می‌بیند.
export default async function FormResponsesPage({ params, searchParams }) {
  const user = await getSessionUser();
  const { id } = await params;
  const sp = await searchParams;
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
    include: {
      calls: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { kind: true, result: true, nextFollowUpOn: true, createdAt: true },
      },
    },
  });

  // آمار بازدید صفحهٔ عمومی این فرم (کل/یکتا/امروز) و روند ۱۴ روز اخیر.
  const [statsMap, daily] = await Promise.all([formViewStats([id]), formViewDaily(id, 14)]);
  const views = statsMap.get(id) || { views: 0, visitors: 0, today: 0 };
  const peak = Math.max(1, ...daily.map((d) => d.views));

  const fields = Array.isArray(form.fields) ? form.fields : [];
  const responses = rows.map((r) => ({
    id: r.id,
    data: r.data && typeof r.data === 'object' ? r.data : {},
    isRead: r.isRead,
    paymentStatus: r.paymentStatus,
    paymentAmount: r.paymentAmount,
    createdAt: r.createdAt.toISOString(),
    call: callSummary(r.calls?.[0] || null),
  }));
  const initialSelectedId = typeof sp?.r === 'string' ? sp.r : '';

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

        <section className="fv-stats" aria-label="آمار بازدید فرم">
          <div className="fv-stats__cards">
            <div className="fv-stat">
              <span className="fv-stat__n">{Number(views.views).toLocaleString('fa-IR')}</span>
              <span className="fv-stat__l">بازدید کل</span>
            </div>
            <div className="fv-stat">
              <span className="fv-stat__n">{Number(views.visitors).toLocaleString('fa-IR')}</span>
              <span className="fv-stat__l">بازدیدکنندهٔ یکتا</span>
            </div>
            <div className="fv-stat">
              <span className="fv-stat__n">{Number(views.today).toLocaleString('fa-IR')}</span>
              <span className="fv-stat__l">بازدید امروز</span>
            </div>
            <div className="fv-stat">
              <span className="fv-stat__n">{Number(responses.length).toLocaleString('fa-IR')}</span>
              <span className="fv-stat__l">پاسخ ثبت‌شده</span>
            </div>
          </div>

          {daily.length > 0 && daily.some((d) => d.views > 0) ? (
            <div className="fv-chart" role="img" aria-label="نمودار بازدید ۱۴ روز اخیر">
              {daily.map((d) => (
                <span
                  key={d.day}
                  className="fv-chart__bar"
                  style={{ height: `${Math.max(4, Math.round((d.views / peak) * 100))}%` }}
                  title={`${d.day} — ${d.views} بازدید، ${d.visitors} نفر`}
                />
              ))}
            </div>
          ) : (
            <p className="fv-empty">هنوز بازدیدی ثبت نشده است. آمار از این پس جمع می‌شود.</p>
          )}
          <p className="fv-note">
            بازدید ربات‌ها، پیش‌نمایش لینک در پیام‌رسان‌ها و بازدید خودتان از پنل شمرده نمی‌شود.
          </p>
        </section>

        <FormResponses
          formId={form.id}
          fields={fields}
          responses={responses}
          initialSelectedId={initialSelectedId}
        />
      </main>
    </div>
  );
}
