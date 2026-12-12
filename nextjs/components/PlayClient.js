'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import PlayStage from '@/components/PlayStage';

const fa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
const pad2 = (n) => String(n).padStart(2, '0');

// تجربهٔ بازی. صفحهٔ بازی هرگز فرم نیست: صحنه، دیالوگ، تصمیم، واکنش، ایستگاه.
// همهٔ امتیازدهی سمت سرور است؛ این‌جا فقط متن و تصمیم جابه‌جا می‌شود.
export default function PlayClient({
  slug, title, firstScene, firstPrelude, totalBeats, totalScenarios, resumable,
}) {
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

  // هر لحظهٔ تازه از بالای کادر شروع می‌شود؛ وگرنه بازیکن وسط صفحهٔ قبلی
  // فرود می‌آید و متن تازه را نمی‌بیند.
  const scrollKey = `${phase}:${current?.beat?.uid || ''}`;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [scrollKey]);

  const total = totalBeats || current?.beat?.totalAll || 15;
  const currentIndex = current?.beat?.globalIndex || 1;

  // ست پشت بازی: صحنهٔ جاری. در پیش‌درآمد صحنهٔ بعد، current از قبل عوض شده است.
  const sceneKey = current?.scenario?.key || firstScene?.key || 's1';

  // هر صحنه با یک «شات معرفی» باز می‌شود؛ لحظه‌های بعد کادر تنگ‌تر و متن
  // کوتاه‌تری دارند تا تصمیم‌ها زودتر برسند.
  const isSceneOpening = phase === 'beat' && current?.beat?.index === 1;

  const beatSeconds = current?.beat?.timeSec || 40;
  const elapsed = Math.max(0, beatSeconds - remaining);
  const timecode = `00:00:${pad2(elapsed)}`;

  const openSlate = phase === 'prelude'
    ? { key: firstScene?.key || 's1', index: 1, total: firstScene?.total || totalScenarios || 3, title: firstScene?.title || title, short: firstScene?.short || '' }
    : phase === 'preludeNext' && current?.scenario
      ? { key: current.scenario.key, index: current.scenario.index, total: current.scenario.total, title: current.scenario.title, short: current.scenario.short }
      : null;

  return (
    <div
      className={`pl-root pl-game pl-cine${phase === 'beat' ? ' is-timing' : ''}`}
      data-phase={phase}
      data-scene={sceneKey}
    >
      <PlayStage scene={sceneKey} phase={phase} dim={phase === 'station'} />
      <div className="pl-cine__scrim" aria-hidden="true" />

      <div className="pl-topbar">
        <button type="button" className="pl-close" onClick={askExit} aria-label="خروج از بازی">✕</button>
        {phase === 'beat' && (
          <span className="pl-rec">
            <span className="pl-rec__dot" aria-hidden="true" />
            <span className="pl-rec__tc">{timecode}</span>
          </span>
        )}
        <span className="pl-counter">
          {current ? `صحنهٔ ${fa(current.scenario.index)} از ${fa(current.scenario.total)}` : 'BARDASHT PLAY'}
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
            <div className="pl-stage">
              <div className="pl-open">
                <div className="pl-open__clap" aria-hidden="true">
                  <span /><span /><span /><span /><span />
                </div>
                <span className="pl-open__kicker">صحنهٔ ۰۱ از {fa(firstScene?.total || totalScenarios || 3)}</span>
                <h1 className="pl-open__title">{firstScene?.title || title}</h1>
                {firstScene?.short && <p className="pl-open__short">{firstScene.short}</p>}
              </div>
            </div>

            <div className="pl-dialogue">
              <p className="pl-speaker">تو در این سه صحنه کیستی؟</p>
              <div className="pl-identity">
                {[['female', 'بازیگر زن'], ['male', 'بازیگر مرد']].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`pl-opt ${gender === key ? 'is-selected' : ''}`}
                    onClick={() => setGender(key)}
                  >
                    <span className="pl-opt__mark" aria-hidden="true" />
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

        {phase === 'preludeNext' && nextPrelude && openSlate && (
          <>
            <div className="pl-stage">
              <div className="pl-open">
                <div className="pl-open__clap" aria-hidden="true">
                  <span /><span /><span /><span /><span />
                </div>
                <span className="pl-open__kicker">
                  صحنهٔ {fa(openSlate.index)} از {fa(openSlate.total)} — پیش‌درآمد
                </span>
                <h1 className="pl-open__title">{openSlate.title}</h1>
                {openSlate.short && <p className="pl-open__short">{openSlate.short}</p>}
              </div>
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
              {nextPrelude.note && <p className="pl-under">{nextPrelude.note}</p>}
            </div>
            {error && <p className="pl-msg pl-msg--err" style={{ marginTop: 14 }}>{error}</p>}
          </>
        )}

        {phase === 'beat' && current && (
          <>
            {isSceneOpening ? (
              <div className="pl-stage">
                <div className="pl-open">
                  <span className="pl-open__kicker">
                    صحنهٔ {fa(current.scenario.index)} از {fa(current.scenario.total)}
                  </span>
                  <h2 className="pl-open__title">{current.scenario.title}</h2>
                  <p className="pl-stage__caption">{current.scenario.scene}</p>
                </div>
              </div>
            ) : (
              <div className="pl-stage pl-stage--tight">
                <div className="pl-scene-chip">
                  <span className="pl-scene-chip__num">{fa(current.scenario.index)}</span>
                  <span className="pl-scene-chip__title">{current.scenario.title}</span>
                </div>
              </div>
            )}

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
                <li key={opt.key}>
                  <button
                    type="button"
                    style={{ animationDelay: `${i * 70}ms` }}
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

            {error && <p className="pl-msg pl-msg--err" style={{ marginTop: 14 }}>{error}</p>}
          </>
        )}

        {phase === 'reaction' && (
          <>
            {timedOut ? (
              <div className="pl-stage pl-stage--reaction">
                <p className="pl-stage__caption">وقت این لحظه تمام شد. این لحظه در محاسبه نمی‌آید.</p>
              </div>
            ) : (
              <>
                <div className="pl-picked">
                  <p className="pl-picked__label">انتخاب تو</p>
                  <p className="pl-picked__text">{picked?.label}</p>
                </div>
                <div className="pl-stage pl-stage--reaction">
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

      {phase === 'beat' && current && (
        <div className={`pl-timerbar${remaining <= 8 ? ' is-low' : ''}`}>
          <div className="pl-timerbar__inner">
            <div className="pl-timer">
              <div
                className="pl-timer__bar"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, remaining / beatSeconds))})` }}
              />
            </div>
            <span className="pl-timer__num">{fa(remaining)}″</span>
          </div>
        </div>
      )}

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
