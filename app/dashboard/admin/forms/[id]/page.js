import { redirect, notFound } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import FormBuilder from '@/components/FormBuilder';

export const metadata = { title: 'ویرایش فرم' };
export const dynamic = 'force-dynamic';

export default async function FormEditorPage({ params }) {
  const user = await getSessionUser();
  const { id } = await params;
  if (!user) redirect(`/auth?next=/dashboard/admin/forms/${id}`);
  if (!isManager(user)) redirect('/dashboard');

  const form = await prisma.form.findUnique({
    where: { id },
    include: { _count: { select: { responses: true } } },
  }).catch(() => null);
  if (!form) notFound();

  const initial = {
    id: form.id,
    slug: form.slug,
    title: form.title,
    description: form.description,
    status: form.status,
    fields: form.fields,
    submitText: form.submitText,
    successText: form.successText,
    notifyBale: form.notifyBale,
    posterImage: form.posterImage,
    smsToRespondent: form.smsToRespondent,
    smsWorkshop: form.smsWorkshop,
    paymentEnabled: form.paymentEnabled,
    paymentAmount: form.paymentAmount,
    paymentTitle: form.paymentTitle,
    paymentOptional: form.paymentOptional,
    paymentInstallments: form.paymentInstallments,
    paymentIntervalDays: form.paymentIntervalDays,
    updatedAt: form.updatedAt.toISOString(),
    responses: form._count.responses,
  };

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="forms" role={user.role} isAdmin isManager={isManager(user)} />
      <main className="main-area">
        <FormBuilder id={id} initial={initial} />
      </main>
    </div>
  );
}
