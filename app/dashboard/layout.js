import DashboardOverlays from '@/components/DashboardOverlays';
import { getSessionUser } from '@/lib/auth';

export default async function DashboardLayout({ children }) {
  const user = await getSessionUser();
  // فیلمساز دستیار هوشمند را نمی‌بیند.
  const showAssistant = user && user.role !== 'filmmaker';
  return (
    <>
      {children}
      {/* پنل نوار سایت را ندارد؛ چت پشتیبانی همین‌جا سوار می‌شود تا دکمهٔ
          «پشتیبانی آنلاین» در سایدبار واقعاً چت را باز کند. هر دو جزء جدا از
          باندل اصلی و بعد از رندر اولیه بارگذاری می‌شوند. */}
      <DashboardOverlays showAssistant={Boolean(showAssistant)} />
    </>
  );
}
