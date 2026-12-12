'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

const AXES = [
  ['t', 'تصویرسازی'],
  ['m', 'درک موقعیت'],
  ['k', 'کنش‌گری'],
  ['g', 'گوش‌دادن'],
  ['r', 'کنترل و ریتم'],
];
const MOODS = [['warm', 'گرم'], ['neutral', 'متعادل'], ['cold', 'سرد']];
const inputStyle = { width: '100%', padding: '8px 10px', border: '1px solid rgba(27,27,27,.16)', borderRadius: 6, font: 'inherit', fontSize: 14, background: '#fff', color: '#111' };
const labelStyle = { display: 'block', fontSize: '.74rem', color: 'var(--muted)', marginBottom: 4 };
const boxStyle = { border: '1px solid rgba(27,27,27,.1)', borderRadius: 10, padding: 14, background: '#fff', display: 'grid', gap: 10 };

// مشخصاتی که کنار محتوا در همین رکورد ذخیره می‌شوند و مستقیماً روی صفحهٔ سایت می‌روند.
const metaKey = (g) => JSON.stringify([g?.title, g?.tagline, g?.description, g?.difficulty, g?.estMinutes, g?.coverImage]);

export default function AdminPlayEditor({ id }) {
  const router = useRouter();
  const [game, setGame] = useState(null);
  const [content, setContent] = useState(null);
  const [versions, setVersions] = useState([]);
  const [errors, setErrors] = useState([]);
  const [tab, setTab] = useState(0);
  const [openBeat, setOpenBeat] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [draftChecksum, setDraftChecksum] = useState('');
  const [publishedChecksum, setPublishedChecksum] = useState('');
  // امضای آخرین محتوایی که واقعاً روی سرور ذخیره شده؛ برای تشخیص ویرایشِ ذخیره‌نشده.
  const savedRef = useRef('');
  const savedMetaRef = useRef('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/play/games/${id}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'خطا در خواندن بازی'); return; }
      setGame(data.game);
      setContent(data.game.draftContent);
      savedRef.current = JSON.stringify(data.game.draftContent);
      savedMetaRef.current = metaKey(data.game);
      setVersions(data.versions || []);
      setErrors(data.validation || []);
      setDraftChecksum(data.draftChecksum || '');
      setPublishedChecksum(data.publishedChecksum || '');
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const dirty = Boolean(content)
    && (savedRef.current !== JSON.stringify(content) || savedMetaRef.current !== metaKey(game));

  // اگر ویرایشی ذخیره نشده باشد، بستن یا ترک صفحه بی‌هشدار انجام نشود.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const mutate = (fn) => setContent((prev) => {
    const next = structuredClone(prev);
    fn(next);
    return next;
  });

  async function save() {
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await fetch(`/api/admin/play/games/${id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: game.title,
          tagline: game.tagline,
          description: game.description,
          difficulty: game.difficulty,
          estMinutes: game.estMinutes,
          coverImage: game.coverImage,
          draftContent: content,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'ذخیره نشد.'); return; }
      setErrors(data.validation || []);
      savedRef.current = JSON.stringify(content);
      savedMetaRef.current = metaKey(game);
      if (data.draftChecksum) setDraftChecksum(data.draftChecksum);
      setNotice('ذخیره شد.');
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    setBusy(true); setError(''); setNotice('');
    try {
      // اول باید ذخیره قطعی شود؛ اگر ذخیره شکست بخورد، انتشارِ نسخهٔ قبلی
      // «موفق» گزارش می‌شد و ویرایشِ کاربر بی‌صدا از دست می‌رفت.
      const put = await fetch(`/api/admin/play/games/${id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: game.title, tagline: game.tagline, description: game.description, difficulty: game.difficulty, estMinutes: game.estMinutes, coverImage: game.coverImage, draftContent: content }),
      });
      const putData = await put.json().catch(() => ({}));
      if (!put.ok) {
        setErrors(putData.validation || []);
        setError(putData.error || 'ذخیرهٔ پیش‌نویس انجام نشد؛ انتشار متوقف شد.');
        return;
      }
      savedRef.current = JSON.stringify(content);
      savedMetaRef.current = metaKey(game);
      const res = await fetch(`/api/admin/play/games/${id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'publish' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors || []);
        setError(data.error || 'انتشار انجام نشد.');
        return;
      }
      setNotice(`نسخهٔ ${data.version} منتشر شد.`);
      await load();
    } catch {
      setError('اتصال برقرار نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p style={{ color: 'var(--muted)' }}>در حال خواندن…</p>;
  if (!game || !content) return <p style={{ color: '#b42318' }}>{error || 'بازی پیدا نشد.'}</p>;

  const scenario = content.scenarios?.[tab];

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {error ? <p style={{ color: '#b42318', fontSize: '.86rem', margin: 0 }}>{error}</p> : null}
      {notice ? <p style={{ color: '#3f6212', fontSize: '.86rem', margin: 0 }}>{notice}</p> : null}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="btn btn--dark btn--sm" onClick={save} disabled={busy}>ذخیرهٔ پیش‌نویس</button>
        <button type="button" className="btn btn--gold btn--sm" onClick={publish} disabled={busy}>انتشار</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => router.push('/dashboard/admin/play/games')}>بازگشت</button>
        <span style={{ fontSize: '.78rem', color: 'var(--muted)' }}>
          {versions.length ? `آخرین نسخهٔ منتشرشده: ${versions[0].version}` : 'هنوز نسخه‌ای منتشر نشده'}
        </span>
        {/* وضعیت واقعی: آیا ویرایش روی سرور نشسته و آیا روی سایت دیده می‌شود. */}
        <span style={{ fontSize: '.78rem', fontWeight: 700, color: dirty ? '#b45309' : '#3f6212' }}>
          {dirty
            ? 'ویرایش ذخیره‌نشده دارید — «ذخیرهٔ پیش‌نویس» را بزنید.'
            : draftChecksum && publishedChecksum && draftChecksum === publishedChecksum
              ? 'پیش‌نویس با نسخهٔ منتشرشده یکی است؛ سایت همین را نشان می‌دهد.'
              : 'ذخیره شده، اما از نسخهٔ منتشرشده جلوتر است — «انتشار» را بزنید.'}
        </span>
      </div>

      {errors.length ? (
        <div style={{ border: '1px solid rgba(180,35,24,.35)', background: '#fff7f6', borderRadius: 8, padding: 12 }}>
          <p style={{ margin: '0 0 6px', fontSize: '.82rem', fontWeight: 700, color: '#b42318' }}>
            {errors.length} ایراد تا انتشار:
          </p>
          <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: '.78rem', color: '#7a2e28', maxHeight: 160, overflow: 'auto' }}>
            {errors.slice(0, 30).map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: '.82rem', color: '#3f6212' }}>محتوا از نظر ساختاری سالم است و آمادهٔ انتشار است.</p>
      )}

      <div style={boxStyle}>
        <h2 style={{ margin: 0, fontSize: '.95rem' }}>مشخصات بازی</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          <label><span style={labelStyle}>عنوان</span><input style={inputStyle} value={game.title || ''} onChange={(e) => setGame({ ...game, title: e.target.value })} /></label>
          <label><span style={labelStyle}>زیرعنوان</span><input style={inputStyle} value={game.tagline || ''} onChange={(e) => setGame({ ...game, tagline: e.target.value })} /></label>
          <label><span style={labelStyle}>درجهٔ سختی</span>
            <select style={inputStyle} value={game.difficulty} onChange={(e) => setGame({ ...game, difficulty: e.target.value })}>
              <option value="easy">آسان</option><option value="medium">متوسط</option><option value="hard">سخت</option>
            </select>
          </label>
          <label><span style={labelStyle}>دقیقه</span><input type="number" style={inputStyle} value={game.estMinutes || 10} onChange={(e) => setGame({ ...game, estMinutes: Number(e.target.value) })} /></label>
        </div>
        <label><span style={labelStyle}>توضیح</span><textarea style={{ ...inputStyle, minHeight: 70 }} value={game.description || ''} onChange={(e) => setGame({ ...game, description: e.target.value })} /></label>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(content.scenarios || []).map((sc, i) => (
          <button
            key={sc.key}
            type="button"
            className={`btn btn--sm ${tab === i ? 'btn--dark' : 'btn--outline'}`}
            onClick={() => { setTab(i); setOpenBeat(null); }}
          >
            {i + 1}. {sc.title}
          </button>
        ))}
      </div>

      {scenario ? (
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={boxStyle}>
            <h2 style={{ margin: 0, fontSize: '.95rem' }}>صحنهٔ {tab + 1}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
              <label><span style={labelStyle}>عنوان</span><input style={inputStyle} value={scenario.title} onChange={(e) => mutate((d) => { d.scenarios[tab].title = e.target.value; })} /></label>
              <label><span style={labelStyle}>توضیح کوتاه</span><input style={inputStyle} value={scenario.short || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].short = e.target.value; })} /></label>
              <label><span style={labelStyle}>درجهٔ سختی</span>
                <select style={inputStyle} value={scenario.difficulty || 'medium'} onChange={(e) => mutate((d) => { d.scenarios[tab].difficulty = e.target.value; })}>
                  <option value="easy">آسان</option><option value="medium">متوسط</option><option value="hard">سخت</option>
                </select>
              </label>
            </div>
            <label><span style={labelStyle}>متن صحنه</span><textarea style={{ ...inputStyle, minHeight: 70 }} value={scenario.scene || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].scene = e.target.value; })} /></label>
            <label><span style={labelStyle}>بریف نقش</span><textarea style={{ ...inputStyle, minHeight: 60 }} value={scenario.brief || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].brief = e.target.value; })} /></label>
          </div>

          <div style={boxStyle}>
            <h3 style={{ margin: 0, fontSize: '.9rem' }}>پیش‌درآمد (بدون امتیاز)</h3>
            <label><span style={labelStyle}>پرسش</span><input style={inputStyle} value={scenario.prelude?.prompt || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].prelude.prompt = e.target.value; })} /></label>
            {(scenario.prelude?.options || []).map((opt, oi) => (
              <div key={opt.key} style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 8 }}>
                <input style={inputStyle} value={opt.label} onChange={(e) => mutate((d) => { d.scenarios[tab].prelude.options[oi].label = e.target.value; })} />
                <select style={inputStyle} value={opt.mood} onChange={(e) => mutate((d) => { d.scenarios[tab].prelude.options[oi].mood = e.target.value; })}>
                  {MOODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
          </div>

          {(scenario.beats || []).map((beat, bi) => (
            <div key={beat.key} style={boxStyle}>
              <button
                type="button"
                onClick={() => setOpenBeat(openBeat === bi ? null : bi)}
                style={{ display: 'flex', justifyContent: 'space-between', width: '100%', background: 'none', border: 0, cursor: 'pointer', padding: 0, font: 'inherit', fontWeight: 700 }}
              >
                <span>لحظهٔ {bi + 1} — {beat.speaker || 'بی‌نام'}</span>
                <span style={{ color: 'var(--muted)' }}>{openBeat === bi ? '−' : '+'}</span>
              </button>

              {openBeat === bi ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  <label><span style={labelStyle}>گوینده</span><input style={inputStyle} value={beat.speaker || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].speaker = e.target.value; })} /></label>
                  {MOODS.map(([mood, label]) => (
                    <label key={mood}>
                      <span style={labelStyle}>دیالوگ آغازین — {label}</span>
                      <textarea style={{ ...inputStyle, minHeight: 54 }} value={beat.trigger?.[mood] || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].trigger[mood] = e.target.value; })} />
                    </label>
                  ))}

                  {(beat.options || []).map((opt, oi) => (
                    <div key={opt.key} style={{ border: '1px dashed rgba(27,27,27,.14)', borderRadius: 8, padding: 10, display: 'grid', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.76rem', color: 'var(--muted)' }}>
                        <span>{opt.key === 'silence' ? 'سکوت' : `کنش ${oi + 1}`}</span>
                      </div>
                      <input style={inputStyle} value={opt.label} onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].options[oi].label = e.target.value; })} />
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>
                        {AXES.map(([key, label]) => (
                          <label key={key}>
                            <span style={{ ...labelStyle, fontSize: '.68rem' }}>{label}</span>
                            <input
                              type="number" min={0} max={4} style={{ ...inputStyle, padding: '6px 8px' }}
                              value={opt.scores?.[key] ?? 0}
                              onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].options[oi].scores[key] = Math.max(0, Math.min(4, Number(e.target.value) || 0)); })}
                            />
                          </label>
                        ))}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 8 }}>
                        <label>
                          <span style={labelStyle}>وضعیت حاصل</span>
                          <select style={inputStyle} value={opt.mood} onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].options[oi].mood = e.target.value; })}>
                            {MOODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                        </label>
                        <label>
                          <span style={labelStyle}>واکنش صحنه</span>
                          <textarea style={{ ...inputStyle, minHeight: 46 }} value={opt.reaction || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].options[oi].reaction = e.target.value; })} />
                        </label>
                      </div>
                      <label>
                        <span style={labelStyle}>درس (در گزارش استفاده می‌شود)</span>
                        <input style={inputStyle} value={opt.lesson || ''} onChange={(e) => mutate((d) => { d.scenarios[tab].beats[bi].options[oi].lesson = e.target.value; })} />
                      </label>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
