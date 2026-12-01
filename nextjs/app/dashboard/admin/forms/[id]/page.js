import { redirect, notFound } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import FormBuilder from '@/components/FormBuilder';

export const metadata = { title: 'ویرایش فرم' };

export default async function FormEditorPage({ params }) {
  const user = await getSessionUser();
  const { id } = await params;
  if (!user) redirect(`/auth?next=/dashboard/admin/forms/${id}`);
  if (!isManager(user)) redirect('/dashboard');

  const exists = await prisma.form.findUnique({ where: { id }, select: { id: true } }).catch(() => null);
  if (!exists) notFound();

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="forms" role={user.role} isAdmin isManager={isManager(user)} />
      <main className="main-area">
        <FormBuilder id={id} />
      </main>
    </div>
  );
}
