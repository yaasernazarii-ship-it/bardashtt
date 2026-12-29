import { publicBeat, genderize, beatUid } from './content';

// مسیر خطی بازی: لحظه‌های همهٔ صحنه‌ها پشت سر هم.
export function timelineOf(content) {
  const out = [];
  (content.scenarios || []).forEach((scenario, scenarioIndex) => {
    (scenario.beats || []).forEach((beat, beatIndex) => {
      out.push({ scenario, beat, scenarioIndex, beatIndex, uid: beatUid(scenario.key, beat.key), index: out.length });
    });
  });
  return out;
}

export function scenarioMeta(content, scenario, indexInTimeline) {
  const scenarios = content.scenarios || [];
  const idx = scenarios.findIndex((s) => s.key === scenario.key);
  return {
    key: scenario.key,
    title: scenario.title,
    short: scenario.short || '',
    scene: scenario.scene || '',
    brief: scenario.brief || '',
    index: idx + 1,
    total: scenarios.length,
  };
}

// بارِ یک لحظه برای مرورگر. امتیازها هرگز اینجا نیستند.
export function payloadAt(content, index, mood, gender) {
  const timeline = timelineOf(content);
  const line = timeline[index];
  if (!line) return null;
  const totalInScenario = (line.scenario.beats || []).length;
  const beat = publicBeat(content, line.scenario, line.beat, line.beatIndex, totalInScenario, mood, gender);
  return {
    scenario: scenarioMeta(content, line.scenario, index),
    beat: { ...beat, uid: line.uid, globalIndex: index + 1, totalAll: timeline.length },
  };
}

// پس از ثبت پاسخ: یا لحظهٔ بعد در همان صحنه، یا ایستگاه پایان صحنه، یا پایان بازی.
export function afterAnswer(content, answeredIndex, mood, gender) {
  const timeline = timelineOf(content);
  const current = timeline[answeredIndex];
  const next = timeline[answeredIndex + 1] || null;

  if (!next) {
    return { finished: true, station: stationOf(content, current.scenario.key), next: null };
  }

  const scenarioChanged = next.scenario.key !== current.scenario.key;
  return {
    finished: false,
    station: scenarioChanged ? stationOf(content, current.scenario.key) : null,
    next: payloadAt(content, answeredIndex + 1, mood, gender),
    // پیش‌درآمد صحنهٔ بعد، برای انتخاب حال صحنه؛ خودِ انتخاب امتیاز ندارد.
    nextPrelude: scenarioChanged ? publicPrelude(next.scenario) : null,
  };
}

// پیش‌درآمد فقط متن و سه گزینه است؛ هیچ امتیازی ندارد که لو برود.
export function publicPrelude(scenario) {
  const prelude = scenario?.prelude;
  if (!prelude) return null;
  return {
    scenarioKey: scenario.key,
    prompt: prelude.prompt || '',
    note: prelude.note || '',
    options: (prelude.options || []).map((x) => ({ key: x.key, label: x.label })),
  };
}

export function stationOf(content, scenarioKey) {
  const st = (content.stations || {})[scenarioKey];
  if (!st) return null;
  return { key: scenarioKey, heading: st.heading || '', next: st.next || null, rest: st.rest || '' };
}

// متن واکنش همان گزینه، با هماهنگی خطاب.
export function reactionOf(beat, optionKey, gender) {
  const opt = (beat.options || []).find((x) => x.key === optionKey);
  if (!opt) return { reaction: '', mood: null };
  return { reaction: genderize(opt.reaction || '', gender), mood: opt.mood || 'neutral' };
}
