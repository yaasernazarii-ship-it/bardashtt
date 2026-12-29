import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import LetterForm from '@/components/LetterForm';
import Icon from '@/components/Icon';

export const metadata = { title: 'ویرایش نامه' };

export default async function EditLetterPage({ params }) {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'letters')) redirect('/dashboard');

  const { id } = await params;
  const letter = await prisma.letter
    .findUnique({
      where: { id },
      include: {
        recipients: {
          orderBy: { createdAt: 'asc' },
          include: { unit: { select: { id: true, name: true } } },
        },
        signatures: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] },
        workflowSteps: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] },
      },
    })
    .catch(() => null);

  if (!letter) notFound();

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="letters" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <div className="letters-detail__title">
            <Link href={`/dashboard/admin/letters/${letter.id}`} className="letters-back">
              <Icon name="arrowLeft" size={14} /> بازگشت به نامه
            </Link>
            <h1 className="dash-head__title">ویرایش نامه</h1>
          </div>
          <p className="dash-head__sub">
            اطلاعات، گیرندگان و امضاکنندگان نامه «{letter.subject}» را ویرایش کنید. وضعیت و شماره‌ها از صفحهٔ جزئیات نامه مدیریت می‌شوند.
          </p>
        </div>
        <LetterForm mode="edit" letter={letter} />
      </main>
    </div>
  );
}
