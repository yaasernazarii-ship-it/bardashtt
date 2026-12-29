'use client';

import { useEffect, useRef, useState } from 'react';

// صحنهٔ پشت بازی: یک «ست» تمام‌صفحه که دوربینش با حرکت اشاره‌گر جابه‌جا می‌شود.
// چهار لایه با عمق‌های مختلف (پلیت، نور، غبار، سیلوئت نزدیک) با سرعت‌های متفاوت
// جابه‌جا می‌شوند تا مغز عمق را باور کند، نه فقط یک عکس تخت.

const SCENES = ['s1', 's2', 's3'];

// ذرات غبار معلق در نور. عددها با یک مولد ثابت ساخته می‌شوند تا خروجی سرور و
// مرورگر مو‌به‌مو یکی باشد و هیدریشن نشکند.
const MOTES = (() => {
  const out = [];
  let seed = 20261212;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 26; i += 1) {
    out.push({
      x: +(rnd() * 100).toFixed(2),
      y: +(rnd() * 100).toFixed(2),
      size: +(1 + rnd() * 2.6).toFixed(2),
      dur: +(12 + rnd() * 16).toFixed(2),
      delay: +(-rnd() * 26).toFixed(2),
      opacity: +(0.1 + rnd() * 0.32).toFixed(3),
    });
  }
  return out;
})();

export default function PlayStage({ scene = 's1', phase = 'prelude', dim = false }) {
  const setRef = useRef(null);
  const prev = useRef(scene);
  const [cut, setCut] = useState(0);

  // هر بار که صحنه عوض می‌شود، یک برش: یک لحظه تاریک و بعد پلیت تازه.
  useEffect(() => {
    if (prev.current === scene) return;
    prev.current = scene;
    setCut((n) => n + 1);
  }, [scene]);

  // دوربین: جابه‌جایی اشاره‌گر، لایه‌ها را با عمق‌های مختلف می‌کشد.
  useEffect(() => {
    const el = setRef.current;
    if (!el) return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarse = window.matchMedia('(pointer: coarse)');
    if (reduce.matches || coarse.matches) return undefined;

    // روی <html> می‌نشیند تا هم لایه‌های ست و هم پنل دیالوگِ شناور آن را ببینند.
    const root = document.documentElement;
    let raf = 0;
    const apply = (x, y) => {
      root.style.setProperty('--px', x.toFixed(3));
      root.style.setProperty('--py', y.toFixed(3));
    };
    const onMove = (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        apply(
          (e.clientX / window.innerWidth - 0.5) * 2,
          (e.clientY / window.innerHeight - 0.5) * 2,
        );
      });
    };
    const reset = () => apply(0, 0);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('blur', reset);
      if (raf) cancelAnimationFrame(raf);
      root.style.removeProperty('--px');
      root.style.removeProperty('--py');
    };
  }, []);

  // پلیت صحنه‌های بعد را پیش از رسیدن به آن‌ها بگیر؛ وگرنه برش، سیاه می‌ماند.
  useEffect(() => {
    const id = setTimeout(() => {
      SCENES.forEach((k) => {
        const im = new Image();
        im.src = `/play/stage/stage-${k}-1280.webp`;
      });
    }, 1200);
    return () => clearTimeout(id);
  }, []);

  const key = SCENES.includes(scene) ? scene : 's1';

  return (
    <div
      ref={setRef}
      className={`pl-set${dim ? ' is-dim' : ''}`}
      data-scene={key}
      data-phase={phase}
      aria-hidden="true"
    >
      <div className="pl-set__world">
        {/* دوربین خیلی آرام نفس می‌کشد؛ این حرکت است که عمق را باورپذیر می‌کند. */}
        <div className="pl-set__layer pl-set__layer--plate">
          <img
            key={key}
            className="pl-set__img"
            src={`/play/stage/stage-${key}-1280.webp`}
            srcSet={`/play/stage/stage-${key}-1280.webp 1280w, /play/stage/stage-${key}-1920.webp 1920w, /play/stage/stage-${key}-2560.webp 2560w`}
            sizes="100vw"
            alt=""
            decoding="async"
            fetchPriority={key === 's1' ? 'high' : 'auto'}
          />
        </div>

        <div className="pl-set__layer pl-set__layer--beams">
          <span className="pl-set__beam" />
          <span className="pl-set__beam" />
          <span className="pl-set__beam" />
        </div>

        <div className="pl-set__layer pl-set__layer--dust">
          {MOTES.map((m, i) => (
            <span
              key={i}
              className="pl-set__mote"
              style={{
                insetInlineStart: `${m.x}%`,
                top: `${m.y}%`,
                width: `${m.size}px`,
                height: `${m.size}px`,
                opacity: m.opacity,
                animationDuration: `${m.dur}s`,
                animationDelay: `${m.delay}s`,
              }}
            />
          ))}
        </div>

        {/* سیلوئت خارج از فوکوس در نزدیک‌ترین لایه: قاب «روی شانهٔ نفر جلو». */}
        <div className="pl-set__layer pl-set__layer--fg">
          <span className="pl-set__shoulder" />
          <span className="pl-set__curtain" />
        </div>
      </div>

      <div className="pl-set__grade" />
      <div className="pl-set__vignette" />
      <div className="pl-set__grain" />
      <div className="pl-set__frame" />

      {cut > 0 && <div key={cut} className="pl-set__cut" />}
    </div>
  );
}
