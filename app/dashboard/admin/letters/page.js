import { redirect } from 'next/navigation';
import { getSessionUser, isManager } from '@/lib/auth';
import { canUsePermission } from '@/lib/staffPermissions';
import DashboardSidebar from '@/components/DashboardSidebar';
import LettersList from '@/components/LettersList';

export const metadata = { title: 'اتوماسیون نامه‌نگاری' };

export default async function AdminLettersPage({ searchParams }) {
  const user = await getSessionUser();
  if (!user || !canUsePermission(user, 'letters')) redirect('/dashboard');
  const sp = (await searchParams) || {};

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="letters" role={user.role} isAdmin={user.role === 'admin'} isManager={isManager(user)} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">اتوماسیون نامه‌نگاری اداری</h1>
          <p className="dash-head__sub">
            ثبت، شماره‌گذاری، ارجاع، امضا، گردش کار و بایگانی نامه‌های وارده، صادره و داخلی سازمان در یک‌جا.
          </p>
        </div>
        <LettersList
          initialTab={typeof sp.tab === 'string' ? sp.tab : 'all'}
          initialKind={typeof sp.kind === 'string' ? sp.kind : ''}
          initialStatus={typeof sp.status === 'string' ? sp.status : ''}
        />
      </main>
    </div>
  );
}
