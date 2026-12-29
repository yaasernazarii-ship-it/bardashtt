import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import LetterForm from '@/components/LetterForm';
import Icon from '@/components/Icon';

export const metadata = { title: 'ثبت نامه جدید' };

export default async function NewLetterPage({ searchParams }) {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'letters')) redirect('/dashboard');

  const sp = await searchParams;
  const replyTo = typeof sp?.replyTo === 'string' ? sp.replyTo : '';

  let parentLetter = null;
  if (replyTo) {
    parentLetter = await prisma.letter
      .findUnique({
        where: { id: replyTo },
        select: { id: true, subject: true, registerNo: true, indicatorNo: true, kind: true, docType: true },
      })
      .catch(() => null);
  }

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="letters" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <div className="letters-detail__title">
            <Link href={parentLetter ? `/dashboard/admin/letters/${parentLetter.id}` : '/dashboard/admin/letters'} className="letters-back">
              <Icon name="arrowLeft" size={14} /> بازگشت
            </Link>
            <h1 className="dash-head__title">{parentLetter ? 'ثبت پاسخ نامه' : 'ثبت نامه جدید'}</h1>
          </div>
          <p className="dash-head__sub">
            نامه را به‌صورت پیش‌نویس ذخیره کنید یا همان هنگام ثبت، شماره ثبت و اندیکاتور بگیرید.
          </p>
        </div>
        <LetterForm
          mode="new"
          replyToId={parentLetter ? parentLetter.id : null}
          parentLetter={parentLetter}
        />
      </main>
    </div>
  );
}
