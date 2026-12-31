import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission, isFullManager } from '@/lib/staffPermissions';
import { prisma } from '@/lib/prisma';
import DashboardSidebar from '@/components/DashboardSidebar';
import LetterDetail from '@/components/LetterDetail';
import Icon from '@/components/Icon';

export const metadata = { title: 'جزئیات نامه' };

export default async function LetterDetailPage({ params }) {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'letters')) redirect('/dashboard');

  const { id } = await params;

  const letter = await prisma.letter
    .findUnique({
      where: { id },
      include: {
        sourceUnit: { select: { id: true, name: true, code: true } },
        targetUnit: { select: { id: true, name: true, code: true } },
        counterparty: true,
        attachments: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, name: true, originalName: true, mime: true, size: true, uploadedByName: true, createdAt: true },
        },
        recipients: { orderBy: { createdAt: 'asc' }, include: { unit: { select: { id: true, name: true } } } },
        signatures: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] },
        workflowSteps: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }], include: { unit: { select: { id: true, name: true } } } },
        referrals: {
          orderBy: { createdAt: 'desc' },
          include: { toUnit: { select: { id: true, name: true } } },
        },
        followups: { orderBy: [{ done: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }] },
        notes: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 150 },
        inReplyTo: { select: { id: true, subject: true, registerNo: true, indicatorNo: true, kind: true } },
        replies: {
          select: { id: true, subject: true, registerNo: true, indicatorNo: true, kind: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    })
    .catch(() => null);

  if (!letter) notFound();

  const viewer = {
    id: user.id,
    isFullManager: isFullManager(user),
    myPendingSignature: letter.signatures.some((s) => s.userId === user.id && s.status === 'pending'),
    myActiveWorkflow: letter.workflowSteps.some((s) => s.userId === user.id && s.status === 'active'),
    myOpenReferral: letter.referrals.some((r) => r.toUserId === user.id && ['new', 'seen', 'in_progress'].includes(r.status)),
  };

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="letters" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 18 }}>
          <div className="letters-detail__title">
            <Link href="/dashboard/admin/letters" className="letters-back">
              <Icon name="arrowLeft" size={14} /> فهرست نامه‌ها
            </Link>
            <h1 className="dash-head__title">جزئیات نامه</h1>
          </div>
        </div>
        <LetterDetail initial={letter} viewer={viewer} />
      </main>
    </div>
  );
}
