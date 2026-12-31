import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import PublicForm from '@/components/PublicForm';
import { prisma } from '@/lib/prisma';
import { siteUrl } from '@/lib/siteUrl';
import { splitAmount, normalizeInstallments, normalizeIntervalDays } from '@/lib/installments';
import { recordFormView } from '@/lib/formViews';

// فرم‌ها باید در هر درخواست خوانده شوند تا تغییر پنل بلافاصله اعمال شود.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const site = await siteUrl();
  const form = await prisma.form.findUnique({
    where: { slug },
    select: { title: true, description: true, status: true, posterImage: true },
  }).catch(() => null);
  if (!form) return { title: 'فرم پیدا نشد', robots: { index: false, follow: false } };
  const url = `${site}/f/${slug}`;
  const description = form.description || 'فرم آنلاین خانواده برداشت';
  // پیش‌نمایش لینک در پیام‌رسان‌ها با پوسترِ خود فرم ساخته می‌شود؛ اگر پوستری
  // نباشد به لوگوی پیش‌فرض برمی‌گردد.
  const previewImage = form.posterImage
    ? (form.posterImage.startsWith('/') ? `${site}${form.posterImage}` : form.posterImage)
    : `${site}/pwa-512.png`;
  return {
    title: form.title,
    description,
    alternates: { canonical: url },
    // پیش‌نمایش لینک در اینستاگرام و پیام‌رسان‌ها از همین تگ‌ها ساخته می‌شود. پیش از
    // این، صفحه og:url و og:image نداشت و پیش‌نمایش لینکِ منتشرشده ناقص می‌ماند.
    openGraph: {
      type: 'website',
      url,
      title: form.title,
      description,
      siteName: 'خانواده برداشت',
      locale: 'fa_IR',
      images: [{ url: previewImage, alt: form.title }],
    },
    twitter: {
      card: 'summary',
      title: form.title,
      description,
      images: [previewImage],
    },
    // فرم‌ها با لینک مستقیم به اشتراک گذاشته می‌شوند و ممکن است دادهٔ شخصی جمع کنند؛
    // عمداً از ایندکس گوگل بیرون می‌مانند.
    robots: { index: false, follow: false },
  };
}

// صفحهٔ فرم عمومی عمداً پوستهٔ کامل سایت (نوار منو، فوتر، چت پشتیبانی و دکمه‌های
// شناور) را ندارد. این صفحه با لینک مستقیم و بیشتر داخل مرورگر خودِ پیام‌رسان‌ها
// باز می‌شود؛ هر جزء اضافه یعنی جاوااسکریپت بیشتر و احتمال بیشتر شکست در WebView.
// فقط فرم و یک هدر/فوتر ساده می‌ماند.
export default async function PublicFormPage({ params }) {
  const { slug } = await params;
  const form = await prisma.form.findUnique({
    where: { slug },
    select: {
      slug: true, id: true, title: true, description: true, status: true, fields: true,
      submitText: true, successText: true, posterImage: true,
      paymentEnabled: true, paymentAmount: true, paymentTitle: true, paymentOptional: true,
      paymentInstallments: true, paymentIntervalDays: true,
    },
  }).catch(() => null);

  if (!form) notFound();

  // شمارندهٔ بازدید: فقط بازدید واقعی انسانی و فرم منتشرشده شمرده می‌شود.
  if (form.status === 'published') {
    await recordFormView(form.id, await headers());
  }

  const fields = Array.isArray(form.fields) ? form.fields : [];

  // طرح اقساط همین‌جا محاسبه می‌شود تا فرم عمومی همان چیزی را نشان دهد که
  // هنگام ثبت‌نام واقعاً پرداخت می‌شود؛ قبلاً تنظیم اقساط فقط در پنل دیده می‌شد.
  const installments = form.paymentEnabled && form.paymentAmount
    ? normalizeInstallments(form.paymentInstallments)
    : 1;
  const paymentPlan = form.paymentEnabled && form.paymentAmount ? {
    amount: form.paymentAmount,
    title: form.paymentTitle,
    optional: form.paymentOptional,
    installments: installments > 1 ? {
      count: installments,
      intervalDays: normalizeIntervalDays(form.paymentIntervalDays),
      first: splitAmount(form.paymentAmount, installments)[0],
    } : null,
  } : null;

  return (
    <div className="pf-shell">
      <header className="pf-bar">
        <a href="/" className="pf-bar__brand">خانواده برداشت</a>
        <a href="tel:02191090934" className="pf-bar__call" dir="ltr">021-91090934</a>
      </header>

      <main className="pf-page">
        <div className="pf-card">
          {form.posterImage ? (
            <div className="pf-poster">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={form.posterImage} alt={form.title} />
            </div>
          ) : null}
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
                payment={paymentPlan}
              />
            ) : (
              <p className="pf-notice">این فرم هنوز فیلدی ندارد.</p>
            )
          ) : (
            <p className="pf-notice">{form.status === 'closed' ? 'این فرم بسته شده است و پاسخ جدید نمی‌پذیرد.' : 'این فرم هنوز منتشر نشده است.'}</p>
          )}
        </div>
      </main>

      <footer className="pf-foot">
        <p>خانواده برداشت — آموزش رایگان بازیگری سینما</p>
      </footer>
    </div>
  );
}
