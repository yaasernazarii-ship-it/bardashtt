import Link from 'next/link';
import PlayLeadForm from './PlayLeadForm';
import PlayShare from './PlayShare';

const fa = (n) => String(n ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

// گزارش اجرا. هیچ بخشی پشت فرم شماره پنهان نیست؛ فرم آخر صفحه است و اختیاری.
export default function PlayReport({ data, token }) {
  const { report, attempt, game } = data;
  const slug = game.slug || 'acting';
  const counts = report.counts || {};

  if (report.kind === 'unfinished') {
    return (
      <div className="pl-root" style={{ paddingBottom: 48 }}>
        <div className="pl-wrap pl-report">
          <div className="pl-report__head">
            <h1 className="pl-title">{report.title}</h1>
            <p className="pl-sub">{report.lead}</p>
          </div>
          <div className="pl-actions">
            <Link href={`/play/${slug}/start`} className="pl-cta" style={{ textDecoration: 'none' }}>شروع دوباره</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pl-root" style={{ paddingBottom: 56 }}>
      <div className="pl-wrap pl-report">
        <div className="pl-report__grid">
          <div className="pl-report__head">
            <h1 className="pl-title" style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)' }}>{report.title}</h1>

            {report.score != null ? (
              <>
                <div className="pl-ring" style={{ '--p': report.score }} aria-label={`شاخص ${fa(report.score)} از ۱۰۰`}>
                  <div className="pl-ring__inner">
                    <div className="pl-ring__num">{fa(report.score)}</div>
                    <div className="pl-ring__of">از ۱۰۰</div>
                  </div>
                </div>
                {report.band && (
                  <>
                    <p className="pl-band">{report.band.title}</p>
                    <p className="pl-band__line">{report.band.line}</p>
                  </>
                )}
              </>
            ) : null}

            {report.kind === 'partial' && report.scenarioIndex != null && (
              <>
                <div className="pl-score-big" style={{ marginTop: 18 }}>{fa(report.scenarioIndex)}</div>
                <p className="pl-score-sub">شاخص این صحنه، از ۱۰۰</p>
                {report.scenarioBand && <p className="pl-band">{report.scenarioBand.title}</p>}
              </>
            )}

            <p className="pl-counts">
              {fa(counts.scenarios)} صحنه · {fa(counts.answers)} لحظه · {fa(counts.silence)} سکوت آگاهانه
              {counts.unanswered ? ` · ${fa(counts.unanswered)} بی‌پاسخ` : ''}
            </p>
          </div>

          <div>
            {report.lead ? (
              <p className="pl-quote" style={{ marginBottom: 22 }}>{report.lead}</p>
            ) : null}

            {report.axes?.length ? (
              <div>
                <h2 className="pl-block__title">پنج محور</h2>
                {report.axes.map((axis, i) => (
                  <div className={`pl-axis ${i === 0 ? 'is-top' : ''}`} key={axis.key}>
                    <div className="pl-axis__top">
                      <span className="pl-axis__label">{axis.label}</span>
                      <span className="pl-axis__num">{fa(axis.pct)}</span>
                    </div>
                    <div className="pl-axis__track">
                      <div className="pl-axis__fill" style={{ width: `${Math.max(2, Math.min(100, axis.pct))}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {report.kind === 'unanswered' && report.strongest ? (
              <div style={{ marginTop: 20 }}>
                <p className="pl-station__fact">قوی‌ترین محور: {report.strongest.label} — {fa(report.strongest.pct)}</p>
                {report.weakest ? <p className="pl-station__fact">ضعیف‌ترین محور: {report.weakest.label} — {fa(report.weakest.pct)}</p> : null}
              </div>
            ) : null}
          </div>
        </div>

        {report.scenarios?.length ? (
          <section className="pl-block">
            <h2 className="pl-block__title">سه صحنه</h2>
            {report.scenarios.map((sc) => (
              <div className="pl-sc-row" key={sc.key}>
                <div className="pl-sc-row__top">
                  <span className="pl-sc-row__title">{sc.title}</span>
                  {sc.index != null ? <span className="pl-sc-row__score">{fa(sc.index)}</span> : <span className="pl-sc-row__score">—</span>}
                </div>
                {sc.note ? <p className="pl-sc-row__note">{sc.note}</p> : null}
              </div>
            ))}
          </section>
        ) : null}

        {report.strengths?.length || report.trainings?.length ? (
          <section className="pl-block pl-two-col">
            {report.strengths?.length ? (
              <div>
                <h2 className="pl-block__title">دو نقطهٔ قوت</h2>
                {report.strengths.map((p, i) => (
                  <div className="pl-point" key={`${p.title}-${i}`}>
                    <p className="pl-point__num">{fa(i + 1).padStart(2, '۰')}</p>
                    <p className="pl-point__title">{p.title}</p>
                    <p className="pl-point__body">{p.body}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {report.trainings?.length ? (
              <div>
                <h2 className="pl-block__title">دو زمینهٔ تمرین</h2>
                {report.trainings.map((p, i) => (
                  <div className="pl-point" key={`${p.title}-${i}`}>
                    <p className="pl-point__num">{fa(i + 1).padStart(2, '۰')}</p>
                    <p className="pl-point__title">{p.title}</p>
                    <p className="pl-point__body">{p.body}</p>
                    {p.practice ? (
                      <div className="pl-practice">
                        <span className="pl-practice__label">تمرین</span>
                        <strong>{p.practice.title}. </strong>
                        {p.practice.body}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {report.silence ? (
          <section className="pl-block">
            <h2 className="pl-block__title">سکوت آگاهانه</h2>
            <p className="pl-quote">{report.silence}</p>
          </section>
        ) : null}

        {report.course ? (
          <section className="pl-block">
            <div className="pl-course">
              <p className="pl-course__title">{report.course.title}</p>
              <p className="pl-course__text">
                پروفایل تو روشن است: محورهای قوی‌ترت و آنچه باید ساخته شود، در همین گزارش آمد. دورهٔ مقدماتی دقیقاً روی همین کار می‌کند.
                {' '}بعد از مقدماتی، مسیر طبیعی: {report.course.nextTitle}.
              </p>
              <div className="pl-course__links">
                {(report.links || []).map((l) => (
                  <Link key={l.href} href={l.href}>{l.label}</Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <PlayShare band={report.band?.title || ''} topAxis={report.axes?.[0]?.label || ''} shareText={report.shareText} />

        <section className="pl-block">
          <div className="pl-limits">
            <p className="pl-limits__title">این گزارش چه چیزی را نمی‌گوید</p>
            <ul>
              {(report.limits || []).map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </section>

        <section className="pl-block">
          <h2 className="pl-block__title">اگر خواستی، گزارش را نگه داریم</h2>
          <PlayLeadForm resultToken={token} />
        </section>

        <section className="pl-block">
          <Link href={`/play/${slug}/start`} className="pl-link-quiet">یک اجرای دیگر</Link>
        </section>
      </div>
    </div>
  );
}
