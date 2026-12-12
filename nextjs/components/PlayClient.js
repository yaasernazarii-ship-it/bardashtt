'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

// تجربهٔ بازی. صفحهٔ بازی هرگز فرم نیست: صحنه، دیالوگ، تصمیم، واکنش، ایستگاه.
// همهٔ امتیازدهی سمت سرور است؛ این‌جا فقط متن و تصمیم جابه‌جا می‌شود.
export default function PlayClient({ slug, title, firstPrelude, totalBeats, totalScenarios, resumable }) {
  const router = useRouter();

  const [phase, setPhase] = useState('prelude'); // prelude | beat | reaction | station | preludeNext
  const [gender, setGender] = useState('female');
  const [attemptId, setAttemptId] = useState(null);
  const [current, setCurrent] = useState(null); // { scenario, beat }
  const [mood, setMood] = useState('neutral');
  const [picked, setPicked] = useState(null);
  const [reaction, setReaction] = useState('');
  const [timedOut, setTimedOut] = useState(false);
  const [station, setStation] = useState(null);
  const [nextBeat, setNextBeat] = useState(null);
  const [nextPrelude, setNextPrelude] = useState(null);
  const [finished, setFinished] = useState(false);
  const [skipped, setSkipped] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [resumeInfo, setResumeInfo] = useState(null);
  const [confirmExit, setConfirmExit] = useState(false);

  const beatStart = useRef(0);
  const submitted = useRef(false);
  const armedFor = useRef(null);

  // به سرور می‌گوییم این لحظه روی صفحه نشست، تا تایمر ۴۰ ثانیه‌ای از همین
  // لحظه شروع شود، نه از لحظهٔ ثبت پاسخ قبلی. فقط یک‌بار برای هر لحظه.
  useEffect(() => {
    const uid = current?.beat?.uid;
    if (phase !== 'beat' || !attemptId || !uid) return;
    if (armedFor.current === uid) return;
    armedFor.current = uid;
    fetch(`/api/play/${slug}/ready`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ attemptId, beatKey: uid }),
    }).catch(() => {});
  }, [phase, current, attemptId, slug]);

  // نمایش دکمهٔ «ادامهٔ بازی» فقط وقتی واقعاً اجرای نیمه‌کاره هست.
  useEffect(() => {
    if (!resumable) return;
    let alive = true;
    fetch('/api/play/resume', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive && d?.attempt?.slug === slug) setResumeInfo(d.attempt); })
      .catch(() => {});
    return () => { alive = false; };
  }, [resumable, slug]);

  const start = useCallback(async ({ preludeKey, restart = false, resume = false } = {}) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/play/${slug}/start`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ preludeKey, gender, restart }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'شروع بازی ممکن نشد.'); return; }
      setAttemptId(data.attemptId);
      setMood(data.mood || 'neutral');
      setCurrent({ scenario: data.scenario, beat: data.beat });
      setPhase('beat');
      setPicked(null); setReaction(''); setStation(null); setNextBeat(null); setNextPrelude(null); setFinished(false); setSkipped([]);
      beatStart.current = Date.now();
      submitted.current = false;
      setRemaining(data.beat?.timeSec || 40);
      if (resume && data.resumed) setResumeInfo(null);
    } catch {
      setError('اتصال برقرار نشد. دوباره تلاش کن.');
    } finally {
      setBusy(false);
    }
  }, [gender, slug]);

  // تایمر: فقط وقتی گزینه‌ها روی صفحه‌اند و پاسخ ثبت نشده.
  useEffect(() => {
    if (phase !== 'beat' || !current) return undefined;
    const startedAt = beatStart.current || Date.now();
    const total = (current.beat.timeSec || 40) * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((startedAt + total - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0 && !submitted.current) {
        submitted.current = true;
        submit(null);
      }
    };
    const id = setInterval(tick, 250);
    tick();
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, current]);

  async function postBeat(optionKey, ms) {
    const res = await fetch(`/api/play/${slug}/beat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        attemptId,
        beatKey: current.beat.uid,
        optionKey,
        ms,
      }),
    });
    return { res, data: await res.json().catch(() => ({})) };
  }

  async function submit(optionKey) {
    if (!current || !attemptId) return;
    setBusy(true);
    setError('');
    const ms = Date.now() - (beatStart.current || Date.now());
    try {
      let { res, data } = await postBeat(optionKey, ms);
      // اگر مهلت همین لحظه گذشته بود، پاسخ بی‌پاسخ ثبت می‌شود، نه خطا.
      if (!res.ok && data?.code === 'expired') {
        ({ res, data } = await postBeat(null, ms));
      }
      if (!res.ok) {
        // اگر نشانگر اجرا جابه‌جا شده بود (مثلاً پاسخ تکراری از شبکهٔ موبایل)،
        // به لحظهٔ جاری سرور برگرد تا بازیکن روی یک لحظهٔ کهنه قفل نشود.
        if (data?.code === 'out-of-order') {
          setError('این لحظه جابه‌جا شده بود؛ به لحظهٔ جاری برگشتم.');
          await start({ resume: true });
          return;
        }
        setError(data?.error || 'پاسخ ثبت نشد.');
        submitted.current = false;
        return;
      }
      const chosen = optionKey ? current.beat.options.find((x) => x.key === optionKey) : null;
      setPicked(chosen);
      setReaction(data.reaction || '');
      setTimedOut(Boolean(data.timedOut));
      if (data.timedOut) setSkipped((prev) => [...prev, current.beat.globalIndex]);
      setMood(data.mood || mood);
      setNextBeat(data.next || null);
      setStation(data.station || null);
      setNextPrelude(data.nextPrelude || null);
      setFinished(Boolean(data.finished));
      setPhase('reaction');
    } catch {
      setError('اتصال قطع است. پاسخ ثبت نشد.');
      submitted.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function finishGame() {
    setBusy(true);
    try {
      const res = await fetch(`/api/play/${slug}/finish`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ attemptId }),
      });
      const data = await res.json();
      if (!res.ok || !data.resultToken) {
        setError(data?.error || 'گزارش ساخته نشد.');
        return;
      }
      router.push(`/play/result/${data.resultToken}`);
    } catch {
      setError('اتصال قطع است. دوباره تلاش کن.');
    } finally {
      setBusy(false);
    }
  }

  async function choosePrelude(optionKey) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/play/${slug}/prelude`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ attemptId, preludeKey: optionKey }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'ادامه ممکن نشد.'); return; }
      setMood(data.mood || 'neutral');
      setCurrent({ scenario: data.scenario, beat: data.beat });
      setNextPrelude(null);
      setStation(null);
      setPicked(null); setReaction(''); setNextBeat(null);
      beatStart.current = Date.now();
      submitted.current = false;
      setRemaining(data.beat?.timeSec || 40);
      setPhase('beat');
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  function continueAfterReaction() {
    if (finished) { finishGame(); return; }
    if (station) { setPhase('station'); return; }
    if (nextBeat) {
      setCurrent({ scenario: nextBeat.scenario, beat: nextBeat.beat });
      setPicked(null); setReaction(''); setTimedOut(false); setNextBeat(null);
      beatStart.current = Date.now();
      submitted.current = false;
      setRemaining(nextBeat.beat.timeSec || 40);
      setPhase('beat');
    }
  }

  function continueAfterStation() {
    if (nextPrelude) {
      // سرِ صحنهٔ بعد همین‌جا باید عوض شود؛ وگرنه پیش‌درآمد صحنهٔ ۲ زیر عنوان
      // صحنهٔ ۱ نشان داده می‌شود.
      if (nextBeat) setCurrent({ scenario: nextBeat.scenario, beat: nextBeat.beat });
      setPhase('preludeNext');
      return;
    }
    if (nextBeat) {
      setCurrent({ scenario: nextBeat.scenario, beat: nextBeat.beat });
      setStation(null);
      setPicked(null); setReaction(''); setTimedOut(false); setNextBeat(null);
      beatStart.current = Date.now();
      submitted.current = false;
      setRemaining(nextBeat.beat.timeSec || 40);
      setPhase('beat');
      return;
    }
    finishGame();
  }

  // خروج وسط بازی: بازی ذخیره می‌شود، ولی تأیید می‌گیریم تا اشتباهی از دست نرود.
  const askExit = () => setConfirmExit(true);

  useEffect(() => {
    if (phase === 'prelude') return undefined;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [phase]);

  const total = totalBeats || current?.beat?.totalAll || 15;
  const currentIndex = current?.beat?.globalIndex || 1;

  return (
    <div className="pl-root pl-game">
      <div className="pl-topbar">
        <button type="button" className="pl-close" onClick={askExit} aria-label="خروج از بازی">✕</button>
        <span className="pl-counter">
          {current ? `صحنهٔ ${fa(current.scenario.index)} از ${fa(current.scenario.total)}` : `BARDASHT PLAY`}
        </span>
      </div>

      {phase !== 'prelude' && phase !== 'preludeNext' && (
        <div className="pl-strip" aria-hidden="true">
          {Array.from({ length: total }).map((_, i) => {
            const n = i + 1;
            const cls = skipped.includes(n) ? 'is-skip' : n < currentIndex ? 'is-done' : n === currentIndex ? 'is-current' : '';
            return <span key={n} className={`pl-strip__cell ${cls}`} />;
          })}
        </div>
      )}

      <div className="pl-body">
        {phase === 'prelude' && (
          <>
            <div className="pl-stage" data-scene="s1">
              <span className="pl-stage__num">۰۱</span>
              <p className="pl-stage__caption">{title}</p>
            </div>
            <div className="pl-brief">
              <p className="pl-brief__label">پیش از شروع</p>
              <p className="pl-brief__text">این انتخاب‌ها امتیاز ندارند؛ فقط حال صحنه را می‌سازند.</p>
            </div>

            <div className="pl-dialogue">
              <p className="pl-speaker">تو در این سه صحنه کیستی؟</p>
              <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                {[['female', 'بازیگر زن'], ['male', 'بازیگر مرد']].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`pl-opt ${gender === key ? 'is-selected' : ''}`}
                    style={{ padding: '12px 16px', border: '1px solid rgba(237,230,214,.12)', borderRadius: 3 }}
                    onClick={() => setGender(key)}
                  >
                    <span className="pl-opt__body"><span className="pl-opt__text">{label}</span></span>
                  </button>
                ))}
              </div>
            </div>

            {firstPrelude && (
              <div className="pl-dialogue">
                <p className="pl-line">{firstPrelude.prompt}</p>
                <ul className="pl-options">
                  {firstPrelude.options.map((opt) => (
                    <li key={opt.key}>
                      <button type="button" className="pl-opt" onClick={() => start({ preludeKey: opt.key })} disabled={busy}>
                        <span className="pl-opt__mark" aria-hidden="true" />
                        <span className="pl-opt__body"><span className="pl-opt__text">{opt.label}</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="pl-under">{firstPrelude.note}</p>
              </div>
            )}

            {resumeInfo && (
              <div className="pl-actions">
                <button type="button" className="pl-cta" onClick={() => start({ resume: true })} disabled={busy}>
                  ادامهٔ بازی — صحنهٔ {fa(resumeInfo.scenarioIndex)} از {fa(resumeInfo.scenarioTotal)}
                </button>
              </div>
            )}

            {error && <p className="pl-msg pl-msg--err" style={{ marginTop: 14 }}>{error}</p>}
          </>
        )}

        {phase === 'preludeNext' && nextPrelude && (
          <>
            <div className="pl-stage" data-scene={current?.scenario?.key || 's2'}>
              <span className="pl-stage__num">{fa(current?.scenario?.index || 2)}</span>
              <p className="pl-stage__caption">{current?.scenario?.title}</p>
            </div>
            <div className="pl-brief">
              <p className="pl-brief__label">پیش‌درآمد</p>
              <p className="pl-brief__text">{nextPrelude.note}</p>
            </div>
            <div className="pl-dialogue">
              <p className="pl-line">{nextPrelude.prompt}</p>
              <ul className="pl-options">
                {nextPrelude.options.map((opt) => (
                  <li key={opt.key}>
                    <button type="button" className="pl-opt" onClick={() => choosePrelude(opt.key)} disabled={busy}>
                      <span className="pl-opt__mark" aria-hidden="true" />
                      <span className="pl-opt__body"><span className="pl-opt__text">{opt.label}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {error && <p className="pl-msg pl-msg--err" style={{ marginTop: 14 }}>{error}</p>}
          </>
        )}

        {phase === 'beat' && current && (
          <>
            <div className="pl-stage" data-scene={current.scenario.key}>
              <span className="pl-stage__num">{fa(current.scenario.index)}</span>
              <p className="pl-stage__caption">{current.scenario.scene}</p>
            </div>

            <div className="pl-brief">
              <p className="pl-brief__label">بریف نقش</p>
              <p className="pl-brief__text">{current.scenario.brief}</p>
            </div>

            <div className="pl-dialogue">
              <p className="pl-speaker">{current.beat.speaker}</p>
              <p className="pl-line">{current.beat.trigger}</p>
            </div>

            <ul className="pl-options">
              {current.beat.options.map((opt, i) => (
                <li key={opt.key} style={{ animationDelay: `${i * 70}ms` }}>
                  <button
                    type="button"
                    className={`pl-opt ${opt.type === 'silence' ? 'pl-opt--silence' : ''}`}
                    onClick={() => { if (submitted.current) return; submitted.current = true; submit(opt.key); }}
                    disabled={busy}
                  >
                    <span className="pl-opt__mark" aria-hidden="true" />
                    <span className="pl-opt__body">
                      <span className="pl-opt__type">{opt.type === 'silence' ? 'سکوت' : 'کنش'}</span>
                      <span className="pl-opt__text">{opt.label}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="pl-timer">
              <div
                className="pl-timer__bar"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, remaining / (current.beat.timeSec || 40)))})` }}
              />
            </div>
            <p className="pl-timer__num">{fa(remaining)}</p>
            {error && <p className="pl-msg pl-msg--err">{error}</p>}
          </>
        )}

        {phase === 'reaction' && (
          <>
            {timedOut ? (
              <div className="pl-stage pl-stage--reaction" data-scene={current?.scenario?.key}>
                <p className="pl-stage__caption">وقت این لحظه تمام شد. این لحظه در محاسبه نمی‌آید.</p>
              </div>
            ) : (
              <>
                <div className="pl-picked">
                  <p className="pl-picked__label">انتخاب تو</p>
                  <p className="pl-picked__text">{picked?.label}</p>
                </div>
                <div className="pl-stage pl-stage--reaction" data-scene={current?.scenario?.key}>
                  <p className="pl-stage__caption">{reaction}</p>
                </div>
              </>
            )}
            <div className="pl-actions">
              <button type="button" className="pl-cta" onClick={continueAfterReaction} disabled={busy}>
                {finished ? 'دیدن گزارش' : 'ادامه'}
              </button>
            </div>
          </>
        )}

        {phase === 'station' && station && (
          <div className="pl-station">
            <h2 className="pl-station__head">{station.heading}</h2>
            {station.stats?.score != null && (
              <>
                <div className="pl-score-big">{fa(station.stats.score)}</div>
                <p className="pl-score-sub">از ۱۰۰</p>
              </>
            )}
            {station.stats?.topAxis && (
              <p className="pl-station__fact" style={{ marginTop: 20 }}>
                قوی‌ترین محور: {station.stats.topAxis.label} — {fa(station.stats.topAxis.pct)}
              </p>
            )}
            {station.stats?.observation && (
              <>
                <p className="pl-station__note-label">آنچه دیدم</p>
                <p className="pl-station__note">{station.stats.observation}</p>
              </>
            )}
            <hr className="pl-station__rule" />
            {station.rest && <p className="pl-station__note">{station.rest}</p>}
            <div className="pl-actions">
              <button type="button" className="pl-cta" onClick={continueAfterStation} disabled={busy}>
                {station.next || 'ادامه'}
              </button>
            </div>
            <button type="button" className="pl-link-quiet" onClick={finishGame} disabled={busy} style={{ background: 'none', border: 0, cursor: 'pointer' }}>
              همین‌جا نتیجه را ببین
            </button>
            {error && <p className="pl-msg pl-msg--err" style={{ marginTop: 12 }}>{error}</p>}
          </div>
        )}
      </div>

      {confirmExit && (
        <div className="pl-overlay" role="dialog" aria-modal="true">
          <div className="pl-modal">
            <p>بازی ذخیره می‌شود. هر وقت خواستی ادامه بده.</p>
            <div className="pl-modal__row">
              <button type="button" className="pl-cta" onClick={() => { setConfirmExit(false); router.push('/play'); }}>
                خروج از بازی
              </button>
              <button type="button" className="pl-link-quiet" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setConfirmExit(false)}>
                برگرد به صحنه
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
