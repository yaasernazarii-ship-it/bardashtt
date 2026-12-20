import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageLayout from '@/components/PageLayout';
import Icon from '@/components/Icon';
import { prisma } from '@/lib/prisma';
import { responseName, responseMobile } from '@/lib/forms';
import { installmentLabel } from '@/lib/installments';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'اقساط ثبت‌نام | خانواده برداشت',
  robots: { index: false, follow: false },
};

const dateFmt = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' });
const money = (n) => Number(n || 0).toLocaleString('fa-IR');

const STATUS = {
  paid: { label: 'پرداخت‌شده', tone: 'paid' },
  pending: { label: 'در انتظار پرداخت', tone: 'pending' },
  canceled: { label: 'لغوشده', tone: 'canceled' },
  failed: { label: 'ناموفق', tone: 'canceled' },
};

// صفحهٔ اقساط برای کسی که حساب کاربری ندارد. دسترسی با توکن تصادفیِ همان پاسخ
// است، نه شمارهٔ فرم یا شناسه؛ پس حدس‌زدنی نیست و فقط صاحب لینک آن را می‌بیند.
export default async function FormInstallmentsPage({ params }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(String(token || ''))) notFound();

  const response = await prisma.formResponse.findUnique({
    where: { payToken: token },
    include: {
      form: { select: { title: true, fields: true, slug: true } },
      installments: { orderBy: { number: 'asc' } },
    },
  });
  if (!response) notFound();

  const fields = Array.isArray(response.form?.fields) ? response.form.fields : [];
  const data = response.data && typeof response.data === 'object' ? response.data : {};
  const name = responseName(fields, data) || 'همراه گرامی';
  const mobile = responseMobile(fields, data);

  const installments = response.installments;
  const total = installments.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const paidSum = installments.filter((i) => i.status === 'paid').reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const remaining = total - paidSum;
  // قسط بعدی: اولین قسطِ پرداخت‌نشده. ترتیب با تاریخ سررسید است تا زودترین قسط اول باشد.
  const next = installments.find((i) => i.status !== 'paid');

  return (
    <PageLayout>
      <div className="page-header"><h1>اقساط ثبت‌نام</h1></div>
      <section style={{ background: 'var(--bg)' }}>
        <div className="container--sm">
          <div className="inst-card">
            <div className="inst-card__head">
              <span className="inst-card__badge">ثبت‌نام اقساطی</span>
              <h2>{response.form?.title || 'ثبت‌نام'}</h2>
              <p className="inst-card__who">
                {name}
                {mobile ? <span dir="ltr"> · {mobile}</span> : null}
              </p>
            </div>

            <div className="inst-summary">
              <div><strong>{money(total)}</strong><span>مبلغ کل (تومان)</span></div>
              <div><strong>{money(paidSum)}</strong><span>پرداخت‌شده</span></div>
              <div className={remaining > 0 ? 'is-due' : ''}><strong>{money(remaining)}</strong><span>مانده</span></div>
            </div>

            {remaining > 0 ? (
              <div className="inst-next">
                <div>
                  <span className="inst-next__label">قسط بعدی</span>
                  <strong>{next ? installmentLabel(next.number, installments.length) : '—'}</strong>
                  <span className="inst-next__meta">
                    {next ? `${money(next.amount)} تومان · سررسید ${dateFmt.format(new Date(next.dueDate))}` : ''}
                  </span>
                </div>
                {next ? (
                  <form action={`/api/forms/pay/${token}`} method="post">
                    <button type="submit" className="btn btn--dark">
                      <Icon name="creditCard" size={18} strokeWidth={1.8} />
                      پرداخت {money(next.amount)} تومان
                    </button>
                  </form>
                ) : null}
              </div>
            ) : (
              <div className="inst-done">
                <Icon name="check" size={26} strokeWidth={1.8} />
                <p>همهٔ اقساط تسویه شده است. ممنون از همراهی شما.</p>
              </div>
            )}

            <ol className="inst-list">
              {installments.map((i) => {
                const st = STATUS[i.status] || STATUS.pending;
                return (
                  <li key={i.id} className={`inst-row inst-row--${st.tone}`}>
                    <span className="inst-row__n">{i.number.toLocaleString('fa-IR')}</span>
                    <div className="inst-row__main">
                      <strong>{money(i.amount)} تومان</strong>
                      <span>سررسید {dateFmt.format(new Date(i.dueDate))}</span>
                    </div>
                    <span className={`inst-row__st inst-row__st--${st.tone}`}>{st.label}</span>
                  </li>
                );
              })}
            </ol>

            <p className="inst-note">
              پرداخت هر قسط آنلاین و از طریق درگاه امن انجام می‌شود. این لینک مخصوص ثبت‌نام شماست؛ آن را برای دیگران نفرستید.
            </p>
            <div className="inst-actions">
              <Link className="btn btn--ghost" href="/">بازگشت به سایت</Link>
            </div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
