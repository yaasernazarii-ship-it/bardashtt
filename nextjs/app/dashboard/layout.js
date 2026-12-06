import BardashtAI from '@/components/BardashtAI';
import SupportChat from '@/components/SupportChat';
import { getSessionUser } from '@/lib/auth';

export default async function DashboardLayout({ children }) {
  const user = await getSessionUser();
  // فیلمساز دستیار هوشمند را نمی‌بیند.
  const showAssistant = user && user.role !== 'filmmaker';
  return (
    <>
      {children}
      {showAssistant && <BardashtAI />}
      {/* پنل نوار سایت را ندارد؛ چت پشتیبانی همین‌جا سوار می‌شود تا دکمهٔ
          «پشتیبانی آنلاین» در سایدبار واقعاً چت را باز کند. */}
      <SupportChat />
    </>
  );
}
