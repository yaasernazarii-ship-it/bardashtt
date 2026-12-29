// ساخت گزارش از نتیجهٔ امتیازدهی. همهٔ متن‌ها از محتوای نسخه می‌آیند تا
// ویرایش پنل، گزارش تلاش‌های بعدی را هم عوض کند.

import { PRACTICE, LIMITS, STATION_NOTES } from './content';
import { sortedAxes, weakestAxis, strongestAxis } from './scoring';

const faNum = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

function pickTitle(pick) {
  return `${pick.scenarioTitle} — لحظهٔ ${faNum(pick.beatIndex)}`;
}

function pickBody(pick) {
  return `«${pick.label}» — ${pick.lesson}`;
}

function silenceText(silenceCount, totalBeats) {
  if (!silenceCount) {
    return 'در این اجرا سکوت را انتخاب نکردی. سکوت در صحنه ابزار است، نه فرار؛ جای تمرین دارد: یک جمله را نگه دار و ببین چه می‌شود.';
  }
  if (totalBeats && silenceCount >= totalBeats) {
    return 'در همهٔ لحظه‌ها سکوت را انتخاب کردی. این خودش یک داده است: صحنه را کامل به دیگری سپردی. در گزارش، محور کنش‌گری پایین‌ترین است — و قابل تمرین‌ترین.';
  }
  return `در این اجرا ${faNum(silenceCount)} بار سکوت را انتخاب کردی — و این با «بی‌پاسخ» فرق دارد: تو تصمیم گرفتی حرف نزنی. سکوت ابزار است؛ سؤال این است که با آن چه می‌سازی.`;
}

function scenarioNotes(content, scoring) {
  return (content.scenarios || []).map((sc) => {
    const res = scoring.perScenario?.[sc.key];
    const notes = STATION_NOTES[sc.key] || {};
    const weak = res ? weakestAxis(res.pct, content.axes) : null;
    return {
      key: sc.key,
      title: sc.title,
      index: res && Number.isFinite(res.index) ? Math.round(res.index) : null,
      note: weak ? (notes[weak.key] || '') : '',
    };
  });
}

function buildStrengths(picks) {
  const top = [...picks].sort((a, b) => b.quality - a.quality).slice(0, 2);
  return top.map((p) => ({ title: pickTitle(p), body: pickBody(p) }));
}

function buildTrainings(picks, axes) {
  const bottom = [...picks].sort((a, b) => a.quality - b.quality).slice(0, 2);
  return bottom.map((p) => ({
    title: pickTitle(p),
    body: pickBody(p),
    practice: null,
  }));
}

export function buildReport({ content, scoring, outcome, reportConfig }) {
  const totalBeats = (content.scenarios || []).reduce((n, sc) => n + (sc.beats?.length || 0), 0);
  const axes = sortedAxes(scoring.pct, content.axes);
  const strongest = strongestAxis(scoring.pct, content.axes);
  const weakest = weakestAxis(scoring.pct, content.axes);
  const scenarios = scenarioNotes(content, scoring);
  const band = outcome.band
    ? (content.bands || []).find((b) => b.key === outcome.band)
    : null;

  const base = {
    counts: {
      scenarios: (content.scenarios || []).length,
      beats: totalBeats,
      answers: scoring.answersCount,
      unanswered: scoring.unansweredCount,
      silence: scoring.silenceCount,
    },
    axes: axes.map((a) => ({ key: a.key, label: a.label, pct: Math.round(a.pct) })),
    scenarios,
    limits: LIMITS,
    links: reportConfig?.links || [],
    course: {
      key: reportConfig?.courseKey || content.courseKey || '01',
      title: reportConfig?.courseTitle || 'دورهٔ مقدماتی (۰۱) — رایگان',
      nextKey: reportConfig?.nextCourseKey || '02',
      nextTitle: reportConfig?.nextCourseTitle || 'دورهٔ تکمیلی (۰۲)',
    },
    shareText: reportConfig?.shareText || '',
    silence: silenceText(scoring.silenceCount, totalBeats),
  };

  // تجربهٔ ناتمام: کمتر از یک صحنه.
  if (outcome.reason === 'too-few') {
    return {
      ...base,
      kind: 'unfinished',
      score: null,
      band: null,
      strengths: [],
      trainings: [],
      title: 'تجربهٔ ناتمام',
      lead: 'این اجرا کامل نشد؛ کمتر از یک صحنه کامل شد و عددی برای گزارش وجود ندارد.',
    };
  }

  // اجرای کامل اما بی‌پاسخ زیاد: شاخص صادر نمی‌شود.
  if (outcome.reason === 'too-many-unanswered') {
    return {
      ...base,
      kind: 'unanswered',
      score: null,
      band: null,
      strengths: [],
      trainings: [],
      title: 'گزارش اجرای ناقص',
      lead: `در ${faNum(scoring.unansweredCount)} لحظه پاسخی ثبت نشد. به همین دلیل شاخص کلی صادر نشد؛ عددی که بر پایهٔ ${faNum(scoring.answersCount)} لحظه ساخته شود، گمراه‌کننده است.`,
      strongest: strongest ? { label: strongest.label, pct: Math.round(strongest.pct) } : null,
      weakest: weakest ? { label: weakest.label, pct: Math.round(weakest.pct) } : null,
    };
  }

  // نیمه‌کاره: بین ۵ تا ۱۴ پاسخ، بدون بی‌پاسخ زیاد.
  const answeredScenarios = scenarios.filter((s) => s.index !== null);
  const partial = answeredScenarios.length < (content.scenarios || []).length;

  const strengths = buildStrengths(scoring.picks);
  const trainings = buildTrainings(scoring.picks, content.axes);
  if (trainings.length && weakest) {
    trainings[0].practice = PRACTICE[weakest.key] || null;
  }

  if (partial) {
    const first = answeredScenarios[0] || null;
    return {
      ...base,
      kind: 'partial',
      score: null,
      band: null,
      title: 'گزارش ناقص',
      lead: `این نتیجه بر پایهٔ ${faNum(answeredScenarios.length)} صحنه از ${faNum((content.scenarios || []).length)} صحنه است.`,
      scenarioIndex: first?.index ?? null,
      scenarioTitle: first?.title || '',
      scenarioBand: first && Number.isFinite(first.index)
        ? (content.bands || []).find((b) => first.index >= b.min && first.index <= b.max) || null
        : null,
      strongest: strongest ? { label: strongest.label, pct: Math.round(strongest.pct) } : null,
      observation: first?.note || '',
      strengths,
      trainings,
    };
  }

  return {
    ...base,
    kind: 'full',
    score: outcome.score,
    band: band ? { key: band.key, title: band.title, line: band.line } : null,
    title: 'گزارش اجرای تو',
    lead: '',
    strengths,
    trainings,
    strongest: strongest ? { label: strongest.label, pct: Math.round(strongest.pct) } : null,
    weakest: weakest ? { label: weakest.label, pct: Math.round(weakest.pct) } : null,
  };
}

// ایستگاه پس از هر صحنه: فقط شاخص همان صحنه، قوی‌ترین محور و یک مشاهده.
export function buildStation({ content, scoring, scenarioKey, station }) {
  const res = scoring.perScenario?.[scenarioKey];
  if (!res) return null;
  const sc = (content.scenarios || []).find((s) => s.key === scenarioKey);
  const top = strongestAxis(res.pct, content.axes);
  const weak = weakestAxis(res.pct, content.axes);
  const notes = STATION_NOTES[scenarioKey] || {};
  return {
    key: scenarioKey,
    heading: station?.heading || 'صحنه تمام شد',
    score: Number.isFinite(res.index) ? Math.round(res.index) : null,
    topAxis: top ? { label: top.label, pct: Math.round(top.pct) } : null,
    observation: weak ? (notes[weak.key] || '') : '',
    next: station?.next || null,
    rest: station?.rest || '',
    title: sc?.title || '',
  };
}
