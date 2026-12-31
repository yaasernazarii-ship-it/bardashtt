import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import DashboardSidebar from '@/components/DashboardSidebar';
import ActorIntroductionForm from '@/components/ActorIntroductionForm';
import ActorPortfolioForm from '@/components/ActorPortfolioForm';
import ResumeRules from '@/components/ResumeRules';
import { loadContent } from '@/lib/siteContent';

export const metadata = { title: 'معرفی بازیگر' };

export default async function StudentIntroductionPage() {
  const user = await getSessionUser();
  // لینک پیامک دعوت به همین صفحه می‌آید؛ بعد از ورود هم کاربر باید همین‌جا برگردد.
  if (!user) redirect('/auth?next=/dashboard/resume');
  if (user.role !== 'student') redirect('/dashboard');

  const t = await loadContent();

  return (
    <div className="dash-layout" style={{ background: 'var(--surface)' }}>
      <DashboardSidebar active="resume" role={user.role} graduated={user.graduated} />
      <main className="main-area">
        <div className="dash-head" style={{ display: 'block', marginBottom: 22 }}>
          <h1 className="dash-head__title">معرفی بازیگر</h1>
          <p className="dash-head__sub">مشخصات و عکس‌های معرفی شما برای مشاهده در بانک بازیگران.</p>
        </div>
        <ActorIntroductionForm />
        <ActorPortfolioForm />

        {/* قوانین عکس و اتود: هر بار باز شدن این صفحه، دو ثانیه بعد نمایش داده می‌شود. */}
        <ResumeRules
          heading={t('resumeRules.heading')}
          intro={t('resumeRules.intro')}
          accept={t('resumeRules.accept')}
          body={t('resumeRules.body')}
        />
      </main>
    </div>
  );
}
