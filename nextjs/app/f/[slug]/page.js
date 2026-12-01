import { notFound } from 'next/navigation';
import PageLayout from '@/components/PageLayout';
import PublicForm from '@/components/PublicForm';
import Icon from '@/components/Icon';
import { prisma } from '@/lib/prisma';
import { siteUrl } from '@/lib/siteUrl';
import { loadContent } from '@/lib/siteContent';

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
  const [form, t] = await Promise.all([
    prisma.form.findUnique({
      where: { slug },
      select: { slug: true, title: true, description: true, status: true, fields: true, submitText: true, successText: true },
    }).catch(() => null),
    loadContent(),
  ]);

  if (!form) notFound();

  const fields = Array.isArray(form.fields) ? form.fields : [];
  const brand = t('cp.hero.title') || 'خانواده برداشت';
  const slogan = t('cp.hero.slogan') || 'تصویر، روایت، اندیشه';
  const requiredCount = fields.filter((f) => f.required).length;

  return (
    <PageLayout>
      <div className="pf-page">
        <div className="pf-shell">
          {/* ستون معرفی — هویت برند و راهنما */}
          <aside className="pf-aside">
            <div className="pf-aside__brand">
              <span className="pf-aside__mark" aria-hidden="true">ب</span>
              <div>
                <b>{brand}</b>
                {slogan ? <small>{slogan}</small> : null}
              </div>
            </div>

            <div className="pf-aside__body">
              <p className="pf-aside__kicker">فرم آنلاین</p>
              <h1 className="pf-aside__title">{form.title}</h1>
              {form.description ? <p className="pf-aside__desc">{form.description}</p> : null}
            </div>

            {form.status === 'published' && fields.length ? (
              <ul className="pf-aside__facts">
                <li><Icon name="clipboard" size={16} /><span>{fields.length.toLocaleString('fa-IR')} پرسش</span></li>
                {requiredCount ? <li><Icon name="check" size={16} /><span>{requiredCount.toLocaleString('fa-IR')} مورد الزامی</span></li> : null}
                <li><Icon name="shield" size={16} /><span>اطلاعات شما محرمانه می‌ماند</span></li>
              </ul>
            ) : null}

            <p className="pf-aside__foot">پاسخ شما مستقیم به تیم ما می‌رسد.</p>
          </aside>

          {/* ستون فرم */}
          <section className="pf-main">
            {form.status === 'published' ? (
              fields.length ? (
                <PublicForm
                  slug={form.slug}
                  fields={fields}
                  submitText={form.submitText}
                  successText={form.successText}
                />
              ) : (
                <div className="pf-state">
                  <span className="pf-state__ico" aria-hidden="true"><Icon name="fileText" size={26} /></span>
                  <p>این فرم هنوز فیلدی ندارد.</p>
                </div>
              )
            ) : (
              <div className="pf-state">
                <span className="pf-state__ico" aria-hidden="true"><Icon name="lock" size={26} /></span>
                <p>{form.status === 'closed' ? 'این فرم بسته شده است و پاسخ جدید نمی‌پذیرد.' : 'این فرم هنوز منتشر نشده است.'}</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </PageLayout>
  );
}
