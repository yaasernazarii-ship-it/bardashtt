// منطق امتیازدهی — فقط سمت سرور. هیچ‌جای این فایل به مرورگر نمی‌رود.
//
// سه قاعدهٔ ثابت (از مشخصات فنی):
//  ۱) مخرج = جمع بیشینهٔ لحظه‌های پاسخ‌داده‌شده؛ لحظهٔ بی‌پاسخ نه صورت می‌گیرد نه مخرج.
//  ۲) شاخص کل تجمیعی است، نه میانگین شاخص صحنه‌ها.
//  ۳) بی‌پاسخ زیاد یا پاسخ کم، شاخص را صادر نمی‌کند.

import { beatUid } from './content';

export function weighted(raw, max, axes) {
  let sum = 0;
  let weightSum = 0;
  const pct = {};
  for (const a of axes) {
    if (!max[a.key]) continue; // محوری که داده ندارد حذف می‌شود
    pct[a.key] = (raw[a.key] / max[a.key]) * 100;
    sum += pct[a.key] * a.weight;
    weightSum += a.weight;
  }
  return { pct, index: weightSum ? sum / weightSum : null };
}

// answers: Map یا آبجکت beatKey → optionKey | null
export function scoreAttempt(content, answers) {
  const axes = content.axes || [];
  const get = (key) => (answers instanceof Map ? answers.get(key) : answers?.[key]);

  const raw = Object.fromEntries(axes.map((a) => [a.key, 0]));
  const max = Object.fromEntries(axes.map((a) => [a.key, 0]));
  const perScenario = {};
  const picks = [];
  let answersCount = 0;
  let unansweredCount = 0;
  let silenceCount = 0;

  for (const sc of content.scenarios || []) {
    const sRaw = Object.fromEntries(axes.map((a) => [a.key, 0]));
    const sMax = Object.fromEntries(axes.map((a) => [a.key, 0]));

    for (const beat of sc.beats || []) {
      const uid = beatUid(sc.key, beat.key);
      const has = answers instanceof Map ? answers.has(uid) : Object.prototype.hasOwnProperty.call(answers || {}, uid);
      if (!has) continue;
      const optionKey = get(uid);

      if (!optionKey) {
        unansweredCount += 1;
        continue;
      }
      const chosen = (beat.options || []).find((opt) => opt.key === optionKey);
      if (!chosen) continue;

      answersCount += 1;
      if (chosen.key === 'silence') silenceCount += 1;

      const quality = axes.reduce((s, a) => s + (chosen.scores?.[a.key] ?? 0), 0);
      picks.push({
        scenarioKey: sc.key,
        scenarioTitle: sc.title,
        beatKey: uid,
        beatIndex: (sc.beats || []).indexOf(beat) + 1,
        optionKey: chosen.key,
        label: chosen.label,
        mood: chosen.mood,
        lesson: chosen.lesson || '',
        quality,
      });

      for (const a of axes) {
        const beatMax = Math.max(...(beat.options || []).map((opt) => opt.scores?.[a.key] ?? 0), 0);
        sRaw[a.key] += chosen.scores?.[a.key] ?? 0;
        sMax[a.key] += beatMax;
        raw[a.key] += chosen.scores?.[a.key] ?? 0;
        max[a.key] += beatMax;
      }
    }

    perScenario[sc.key] = weighted(sRaw, sMax, axes);
  }

  const overall = weighted(raw, max, axes);
  return {
    raw,
    max,
    pct: overall.pct,
    perScenario,
    overallIndex: overall.index,
    answersCount,
    unansweredCount,
    silenceCount,
    picks,
  };
}

export function bandFor(score, bands) {
  const list = bands || [];
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  return list.find((b) => n >= b.min && n <= b.max) || list[list.length - 1] || null;
}

// ترتیب محورها از قوی به ضعیف، برای نمودار گزارش.
export function sortedAxes(pct, axes) {
  return (axes || [])
    .filter((a) => Number.isFinite(pct?.[a.key]))
    .map((a) => ({ ...a, pct: pct[a.key] }))
    .sort((a, b) => b.pct - a.pct);
}

export function weakestAxis(pct, axes) {
  const sorted = sortedAxes(pct, axes);
  return sorted.length ? sorted[sorted.length - 1] : null;
}

export function strongestAxis(pct, axes) {
  const sorted = sortedAxes(pct, axes);
  return sorted.length ? sorted[0] : null;
}

// تصمیم نهایی دربارهٔ وضعیت و صدور شاخص.
export function resolveOutcome(scoring, config) {
  const minAnswers = config.minAnswersForScore ?? 5;
  const maxUnanswered = config.maxUnansweredForScore ?? 4;

  if (scoring.answersCount < minAnswers) {
    return { status: 'partial', score: null, band: null, issued: false, reason: 'too-few' };
  }
  if (scoring.unansweredCount >= maxUnanswered) {
    return { status: 'completed', score: null, band: null, issued: false, reason: 'too-many-unanswered' };
  }
  const score = Math.round(scoring.overallIndex ?? 0);
  const band = bandFor(score, config.bands);
  return { status: 'completed', score, band: band?.key || null, issued: true, reason: null };
}
