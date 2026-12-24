import { notFound } from 'next/navigation';
import PlayReport from '@/components/PlayReport';
import { loadReport } from '@/lib/play/loadReport';
import '../../play.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'گزارش اجرا',
  robots: { index: false, follow: false },
};

// گزارش حاوی دادهٔ شخصی است؛ عمداً noindex و فقط با توکن امضاشده.
export default async function PlayResultPage({ params }) {
  const { token } = await params;
  const data = await loadReport(token);
  if (!data) notFound();

  return (
    <div className="pl-root" style={{ minHeight: '100vh' }}>
      <div className="pl-topbar">
        <a href="/play" className="pl-close" aria-label="بازگشت به بازی" style={{ textDecoration: 'none' }}>✕</a>
        <span className="pl-counter">گزارش اجرا</span>
      </div>
      <PlayReport data={data} token={token} />
    </div>
  );
}
