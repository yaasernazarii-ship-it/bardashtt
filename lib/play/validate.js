// اعتبارسنجی محتوای بازی پیش از انتشار. اگر یکی رد شود، انتشار متوقف می‌شود
// و پیام دقیق به مدیر برمی‌گردد.
const MOODS = new Set(['warm', 'neutral', 'cold']);
const AXIS_KEYS = ['t', 'm', 'k', 'g', 'r'];

export function validateContent(content) {
  const errors = [];
  if (!content || typeof content !== 'object') return ['محتوای بازی خالی است.'];

  const axes = Array.isArray(content.axes) ? content.axes : [];
  if (axes.length !== 5) errors.push('بازی باید دقیقاً پنج محور داشته باشد.');
  const weightSum = axes.reduce((s, a) => s + Number(a.weight || 0), 0);
  if (axes.length && Math.abs(weightSum - 1) > 0.001) {
    errors.push(`جمع وزن محورها باید ۱ باشد (الان ${weightSum.toFixed(2)}).`);
  }
  for (const a of axes) {
    if (!AXIS_KEYS.includes(a.key)) errors.push(`کلید محور نامعتبر است: ${a.key}`);
    if (!a.label) errors.push(`محور ${a.key} برچسب ندارد.`);
  }

  const bands = Array.isArray(content.bands) ? content.bands : [];
  if (bands.length !== 4) errors.push('باید چهار بازهٔ شاخص تعریف شود.');
  const sorted = [...bands].sort((a, b) => a.min - b.min);
  if (sorted.length && (sorted[0].min !== 0 || sorted[sorted.length - 1].max !== 100)) {
    errors.push('بازه‌ها باید از ۰ تا ۱۰۰ باشند.');
  }
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].min !== sorted[i - 1].max + 1) errors.push('بازه‌ها باید پیوسته باشند.');
  }

  const scenarios = Array.isArray(content.scenarios) ? content.scenarios : [];
  if (scenarios.length !== 3) errors.push('بازی باید سه صحنه داشته باشد.');

  for (const sc of scenarios) {
    const label = sc.title || sc.key;
    if (!sc.scene) errors.push(`صحنهٔ «${label}» متن صحنه ندارد.`);
    if (!sc.brief) errors.push(`صحنهٔ «${label}» بریف نقش ندارد.`);

    const prelude = sc.prelude || {};
    const preludeMoods = new Set((prelude.options || []).map((x) => x.mood));
    if ((prelude.options || []).length !== 3) errors.push(`پیش‌درآمد «${label}» باید سه گزینه داشته باشد.`);
    if (preludeMoods.size !== 3) errors.push(`گزینه‌های پیش‌درآمد «${label}» باید سه حال متفاوت داشته باشند.`);

    const beats = Array.isArray(sc.beats) ? sc.beats : [];
    if (beats.length !== 5) errors.push(`صحنهٔ «${label}» باید پنج لحظه داشته باشد.`);

    beats.forEach((beat, bi) => {
      const beatLabel = `${label} / لحظهٔ ${bi + 1}`;
      for (const mood of ['warm', 'neutral', 'cold']) {
        if (!String(beat.trigger?.[mood] || '').trim()) errors.push(`${beatLabel}: دیالوگ ${mood} خالی است.`);
      }
      const options = Array.isArray(beat.options) ? beat.options : [];
      const actions = options.filter((o) => o.key !== 'silence');
      const silence = options.filter((o) => o.key === 'silence');
      if (actions.length !== 3) errors.push(`${beatLabel}: باید سه کنش داشته باشد.`);
      if (silence.length !== 1) errors.push(`${beatLabel}: باید دقیقاً یک گزینهٔ سکوت داشته باشد.`);

      for (const opt of options) {
        if (!String(opt.label || '').trim()) errors.push(`${beatLabel}: یکی از گزینه‌ها متن ندارد.`);
        if (!MOODS.has(opt.mood)) errors.push(`${beatLabel}: وضعیت گزینهٔ «${opt.label}» معتبر نیست.`);
        if (!String(opt.reaction || '').trim()) errors.push(`${beatLabel}: واکنش گزینهٔ «${opt.label}» خالی است.`);
        for (const key of AXIS_KEYS) {
          const v = opt.scores?.[key];
          if (!Number.isInteger(v) || v < 0 || v > 4) {
            errors.push(`${beatLabel}: امتیاز «${key}» گزینهٔ «${opt.label}» باید عددی ۰ تا ۴ باشد.`);
          }
        }
      }
    });
  }

  return errors;
}
