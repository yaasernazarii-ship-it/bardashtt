import { notFound } from 'next/navigation';
import Link from 'next/link';
import PageLayout from '@/components/PageLayout';
import { getPublishedGame } from '@/lib/play/game';
import { siteUrl } from '@/lib/siteUrl';
import { jsonLdScript } from '@/lib/seo';
import '../play.css';

export const dynamic = 'force-dynamic';

const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
const DIFF = { easy: 'آسان', medium: 'متوسط', hard: 'سخت' };

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const data = await getPublishedGame(slug);
  if (!data) return { title: 'بازی پیدا نشد' };
  return {
    title: data.game.title,
    description: data.game.description || data.game.tagline || '',
    alternates: { canonical: `/play/${slug}` },
    openGraph: {
      title: data.game.title,
      description: data.game.description || data.game.tagline || '',
      images: data.game.coverImage ? [data.game.coverImage] : undefined,
    },
  };
}

export default async function PlayGamePage({ params }) {
  const { slug } = await params;
  const data = await getPublishedGame(slug);
  if (!data) notFound();

  const { game, content } = data;
  const site = await siteUrl();
  const scenes = content.scenarios || [];
  const totalBeats = scenes.reduce((n, s) => n + (s.beats?.length || 0), 0);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Game',
    name: game.title,
    description: game.description || game.tagline || '',
    url: `${site}/play/${slug}`,
    image: game.coverImage ? `${site}${game.coverImage}` : undefined,
    inLanguage: 'fa-IR',
    genre: 'Simulation',
    gamePlatform: 'Web browser',
    playMode: 'SinglePlayer',
    numberOfPlayers: { '@type': 'QuantitativeValue', value: 1 },
    timeRequired: `PT${game.estMinutes || 10}M`,
    publisher: { '@type': 'Organization', name: 'خانواده برداشت', url: site },
  };

  return (
    <PageLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <div className="pl-root" style={{ paddingBottom: 48 }}>
        <div className="pl-wrap">
          <section className="pl-hero">
            <div
              className="pl-hero__media"
              style={{ backgroundImage: `url(${game.coverImage || '/play/hero.jpg'})` }}
              role="img"
              aria-label={game.title}
            />
            <div className="pl-hero__body">
              <span className="pl-eyebrow">BARDASHT PLAY</span>
              <h1 className="pl-title">{game.title}</h1>
              <p className="pl-sub">{game.tagline}</p>
              <Link href={`/play/${slug}/start`} className="pl-cta pl-cta--wide" style={{ textDecoration: 'none' }}>
                شروع بازی
              </Link>
              <p className="pl-under">
                {fa(scenes.length)} صحنه · {fa(totalBeats)} تصمیم · حدود {fa(game.estMinutes || 10)} دقیقه · بدون ثبت‌نام
              </p>
            </div>
          </section>

          {game.description ? (
            <section className="pl-section">
              <p style={{ fontSize: '0.94rem', lineHeight: 1.95, color: 'rgba(237,230,214,.72)', margin: 0 }}>
                {game.description}
              </p>
            </section>
          ) : null}

          <section className="pl-section">
            <h2 className="pl-h2">صحنه‌ها</h2>
            <div className="pl-scenes">
              {scenes.map((s, i) => (
                <div className="pl-scene" key={s.key}>
                  <span className="pl-scene__num">{fa(i + 1).padStart(2, '۰')}</span>
                  <div>
                    <h3 className="pl-scene__title">{s.title}</h3>
                    <p className="pl-scene__meta">
                      {s.short}
                      {s.short ? ' · ' : ''}
                      {DIFF[s.difficulty] || 'متوسط'} · {fa(s.minutes || 4)} دقیقه · {fa((s.beats || []).length)} لحظه
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </PageLayout>
  );
}
