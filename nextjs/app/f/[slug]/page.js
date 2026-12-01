import { notFound } from 'next/navigation';
import PageLayout from '@/components/PageLayout';
import PublicForm from '@/components/PublicForm';
import { prisma } from '@/lib/prisma';
import { siteUrl } from '@/lib/siteUrl';

// فرم‌ها باید در هر درخواست خوانده شوند تا تغییر پنل بلافاصله اعمال شود.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const site = await siteUrl();
  const form = await prisma.form.findUnique({ where: { slug }, select: { title: true, description: true, status: true } }).catch(() => null);
  if (!form) return { title: 'فرم پیدا نشد', robots: { index: false, follow: false } };
  return {
    title: form.title,
    description: form.description || undefined,
    alternates: { canonical: `${site}/f/${slug}` },
    // فرم‌ها با لینک مستقیم به اشتراک گذاشته می‌شوند و ممکن است دادهٔ شخصی جمع کنند؛
    // عمداً از ایندکس گوگل بیرون می‌مانند.
    robots: { index: false, follow: false },
  };
}

export default async function PublicFormPage({ params }) {
  const { slug } = await params;
  const form = await prisma.form.findUnique({
    where: { slug },
    select: { slug: true, title: true, description: true, status: true, fields: true, submitText: true, successText: true },
  }).catch(() => null);

  if (!form) notFound();

  const fields = Array.isArray(form.fields) ? form.fields : [];

  return (
    <PageLayout>
      <div className="pf-page">
        <div className="pf-card">
          <header className="pf-head">
            <span className="pf-head__badge">فرم آنلاین</span>
            <h1 className="pf-title">{form.title}</h1>
            {form.description ? <p className="pf-desc">{form.description}</p> : null}
          </header>

          {form.status === 'published' ? (
            fields.length ? (
              <PublicForm
                slug={form.slug}
                fields={fields}
                submitText={form.submitText}
                successText={form.successText}
              />
            ) : (
              <p className="pf-notice">این فرم هنوز فیلدی ندارد.</p>
            )
          ) : (
            <p className="pf-notice">{form.status === 'closed' ? 'این فرم بسته شده است و پاسخ جدید نمی‌پذیرد.' : 'این فرم هنوز منتشر نشده است.'}</p>
          )}
        </div>
      </div>
    </PageLayout>
  );
}
