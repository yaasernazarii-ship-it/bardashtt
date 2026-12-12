import { notFound } from 'next/navigation';
import PlayClient from '@/components/PlayClient';
import { getPublishedGame } from '@/lib/play/game';
import { publicPrelude, timelineOf } from '@/lib/play/flow';
import '../../play.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'بازی',
  robots: { index: false, follow: false },
};

// صفحهٔ خودِ بازی. عمداً بدون نوار سایت و فوتر است تا تجربه تمام‌صفحه بماند
// و عمداً noindex است؛ نتیجهٔ هر اجرا دادهٔ شخصی است.
export default async function PlayStartPage({ params }) {
  const { slug } = await params;
  const data = await getPublishedGame(slug);
  if (!data) notFound();

  const { game, content } = data;
  const firstScenario = (content.scenarios || [])[0];
  const totalBeats = timelineOf(content).length;

  return (
    <PlayClient
      slug={slug}
      title={game.title}
      firstPrelude={publicPrelude(firstScenario)}
      totalBeats={totalBeats}
      totalScenarios={(content.scenarios || []).length}
      resumable
    />
  );
}
