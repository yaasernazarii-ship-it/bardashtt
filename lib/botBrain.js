import { prisma } from './prisma';
import { normalize, tokens, stem, STOP } from './siteIndex';
import { tidy } from './persianText';

// ── مغز مستقل پاسخ‌گو ────────────────────────────────────────────────
//
// این ماژول کاری می‌کند که یک جست‌وجوی ساده نمی‌تواند: پرسش محاوره‌ای و
// غلط‌تایپی را می‌فهمد، گفتگو را دنبال می‌کند، وقتی مطمئن نیست سؤال
// روشن‌کننده می‌پرسد، و از پرسش‌های بی‌پاسخ یاد می‌گیرد.
//
// اصل: هیچ سرویس بیرونی و هیچ مدلی لازم نیست. همه‌چیز قاعده‌مند و قابل
// بررسی است. اگر مدیر پاسخی را در پنل «آموزش» بدهد، همان پاسخ بر همه‌چیز
// اولویت می‌گیرد؛ پس ربات با گذشت زمان بهتر می‌شود، بدون آموزش مدل.

// ── ۱) تحمل غلط تایپی ────────────────────────────────────────────────
// بازدیدکننده «ثبتنام»، «هزينه»، «ادرس» یا «کلاس‌ها» می‌نویسد. نرمال‌سازی
// فارسی بخشی را می‌گیرد، ولی غلط تایپی («قيمت» با ی اشتباه، «هزینه» با
// یک «ز» کم) فقط با فاصلهٔ ویرایشی قابل تشخیص است.
//
// واژگان از خود فهرست سایت ساخته می‌شود، پس با تغییر محتوا خودکار
// به‌روز می‌شود.

let vocabCache = { ref: null, words: new Set(), byInitial: new Map(), df: new Map() };

function buildVocabulary(entries) {
  if (vocabCache.ref === entries) return vocabCache;
  const words = new Set();
  const byInitial = new Map();
  const df = new Map();
  for (const e of entries) {
    const seen = new Set();
    for (const w of tokens(`${e.title} ${e.text}`)) {
      const s = stem(w);
      if (s.length < 3) continue;
      words.add(s);
      if (!byInitial.has(s[0])) byInitial.set(s[0], []);
      byInitial.get(s[0]).push(s);
      if (!seen.has(s)) { seen.add(s); df.set(s, (df.get(s) || 0) + 1); }
    }
  }
  vocabCache = { ref: entries, words, byInitial, df };
  return vocabCache;
}

// واژه‌های کلیدی پرسش را با فراوانی‌شان در فهرست برمی‌گرداند. برای تشخیص
// «واژهٔ کم‌تکرارِ» پرسش لازم است: اگر مدخل برنده آن واژه را نداشته باشد،
// یعنی فقط بخشی از پرسش را پوشش داده است.
export function indexStats(entries) {
  return buildVocabulary(entries);
}

// فاصلهٔ ویرایشی با سقف؛ هرجا از سقف گذشت، همان سقف برگردانده می‌شود.
function editDistance(a, b, cap = 2) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + cost);
      diag = tmp;
      if (prev[j] < rowMin) rowMin = prev[j];
    }
    if (rowMin > cap) return cap + 1;
  }
  return prev[b.length];
}

// نزدیک‌ترین واژهٔ واقعیِ سایت به یک واژهٔ ناشناخته. فقط فاصلهٔ ۱ پذیرفته
// می‌شود: با فاصلهٔ ۲، واژه‌های درست ولی کم‌تکرار سایت («استادها» → «استادان»)
// عوض می‌شوند و معنا از دست می‌رود.
function nearest(word, vocab) {
  if (word.length < 5) return null;
  const pool = vocab.byInitial.get(word[0]) || [];
  let best = null;
  for (const candidate of pool) {
    if (candidate.length < 4) continue;
    if (editDistance(word, candidate, 1) === 1) { best = candidate; break; }
  }
  return best;
}

// پرسش را پیش از جست‌وجو اصلاح می‌کند. واژه‌هایی که در سایت نیستند و با یک
// حرف جاافتاده/اشتباه به یک واژهٔ واقعی نزدیک‌اند، به همان برگردانده می‌شوند.
// بیشتر غلط‌های رایج («هزينه»، «ادرس»، «بازيگري») را نرمال‌سازی فارسی گرفته
// است؛ این لایه فقط حرف جاافتاده را می‌گیرد و عمداً محافظه‌کار است.
export function fixTypos(question, entries) {
  const vocab = buildVocabulary(entries);
  if (!vocab.words.size) return String(question || '');
  const raw = normalize(question);
  if (!raw) return raw;
  const fixed = raw.split(' ').map((w) => {
    if (w.length < 5 || STOP.has(w) || vocab.words.has(stem(w))) return w;
    const near = nearest(w, vocab);
    return near || w;
  });
  return fixed.join(' ');
}

// ── ۲) ادامهٔ گفتگو ──────────────────────────────────────────────────
// «قیمتش چنده؟» یا «بیشتر توضیح بده» به‌تنهایی موضوع ندارد. دو حالت جدا
// داریم و رفتارشان فرق دارد:
//   • «بیشتر توضیح بده» یعنی همان پاسخ قبلی را بازتر بگو.
//   • «هزینه‌اش چنده؟» پرسش تازه‌ای است دربارهٔ همان موضوع؛ پاسخ باید
//     از متنی بیاید که هم واژهٔ تازه را دارد و هم به موضوع قبلی مربوط است.
const META_FOLLOW_UP = /^(بیشتر|ادامه|توضیح|یعنی|مثال|منظورت|دقیق‌تر|دقیقتر)/;

export function isMetaFollowUp(question) {
  const q = normalize(question);
  return META_FOLLOW_UP.test(q) && tokens(question).length <= 2;
}

export function isFollowUp(question) {
  if (isMetaFollowUp(question)) return true;
  return tokens(question).length <= 1;
}

// واژه‌های موضوع از پیام قبلیِ بازدیدکننده. برای تقویت مدخل‌هایی استفاده
// می‌شود که هم پاسخ پرسش تازه را دارند و هم به همان موضوع مربوط‌اند.
export function topicTokens(question) {
  return [...new Set(tokens(question).map(stem))].slice(0, 6);
}

// ── ۳) سؤال روشن‌کننده ───────────────────────────────────────────────
// وقتی پرسش به‌تنهایی موضوع ندارد («قیمت؟»، «دوره»)، حدس زدن یعنی پاسخ
// اشتباه. پرسیدن یک سؤال کوتاه با گزینه‌های آماده هم دقیق‌تر است و هم
// بازدیدکننده را یک کلیک به جواب نزدیک می‌کند.
const PRICE_ONLY = new Set(['قیمت', 'هزینه', 'شهریه', 'پول', 'پرداخت', 'چقدر', 'قیمتش', 'هزینه‌اش', 'هزینهاش']);
const COURSE_ONLY = new Set(['دوره', 'کلاس', 'اموزش', 'دوره‌ها', 'کلاس‌ها', 'دورهها', 'کلاسها']);

function isSubset(tokensList, set) {
  return tokensList.length > 0 && tokensList.every((t) => set.has(t) || set.has(stem(t)));
}

export function clarifyFor(question, hits = []) {
  const qt = tokens(question);

  if (!qt.length) {
    return {
      text: 'سؤال‌تان را کمی بازتر بنویسید تا دقیق راهنمایی کنم. مثلاً دربارهٔ دوره‌ها، هزینه، نشانی شعبه یا ثبت‌نام بپرسید.',
      suggestions: ['دوره‌های حضوری چه‌هایی هستند؟', 'شهریه دوره‌ها چقدر است؟', 'آدرس شعبه‌ها کجاست؟'],
    };
  }

  if (isSubset(qt, PRICE_ONLY)) {
    return {
      text: 'قیمت چه چیزی را می‌خواهید بدانید؟ هر کدام را بگویید تا عدد دقیقش را از سایت بگویم.',
      suggestions: ['شهریه دوره‌های حضوری چقدر است؟', 'هزینه دوره‌های غیرحضوری چقدر است؟', 'قیمت کتاب پنج سؤال طلایی چنده؟'],
    };
  }

  if (isSubset(qt, COURSE_ONLY)) {
    return {
      text: 'دوره‌ها دو مسیر دارند؛ کدام را می‌خواهید؟',
      suggestions: ['دوره‌های حضوری چه‌هایی هستند؟', 'دوره غیرحضوری دارید؟'],
    };
  }

  // چند مدخلِ تقریباً هم‌امتیاز از صفحه‌های مختلف: موضوع روشن نیست و
  // انتخاب یکی، پاسخ اشتباه می‌دهد. به‌جای حدس، موضوع را می‌پرسیم.
  const top = hits.slice(0, 3);
  if (top.length >= 3) {
    const urls = new Set(top.map((h) => h.url));
    const close = top[0].score > 0 && top[2].score >= top[0].score * 0.82;
    if (urls.size >= 3 && close) {
      return {
        text: 'چند موضوع نزدیک به هم پیدا کردم. کدام را می‌خواهید؟',
        suggestions: top.map((h) => tidy(String(h.title || '').replace(/\s+/g, ' ')).slice(0, 60)).filter(Boolean),
      };
    }
  }

  return null;
}

// ── ۴) پاسخ‌های آموخته‌شده ────────────────────────────────────────────
// مدیری که در پنل برای یک پرسش پاسخ می‌نویسد، انتظار دارد همان پرسش دیگر
// بی‌پاسخ نماند. این پاسخ‌ها پیش از جست‌وجوی عمومی بررسی می‌شوند.
let taughtCache = { at: 0, rows: [] };
const TAUGHT_TTL = 60 * 1000;

export function clearTaughtCache() {
  taughtCache = { at: 0, rows: [] };
}

export async function taughtEntries({ force = false } = {}) {
  const now = Date.now();
  if (!force && taughtCache.rows.length && now - taughtCache.at < TAUGHT_TTL) return taughtCache.rows;
  try {
    const rows = await prisma.botAnswer.findMany({
      where: { published: true },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });
    taughtCache = {
      at: now,
      rows: rows.map((r) => ({
        id: `t:${r.id}`,
        kind: 'taught',
        title: r.question,
        text: r.answer,
        url: r.url || '/faq',
        keywords: r.keywords || '',
      })),
    };
  } catch {
    // جدول هنوز ساخته نشده یا دیتابیس در دسترس نیست؛ پاسخ‌گو باید کار کند.
    taughtCache = { at: now, rows: [] };
  }
  return taughtCache.rows;
}

export async function bumpTaughtHit(id) {
  try { await prisma.botAnswer.update({ where: { id: id.replace(/^t:/, '') }, data: { hits: { increment: 1 } } }); } catch { /* آماری، بی‌اهمیت */ }
}

// ── ۵) یادگیری از پرسش بی‌پاسخ ───────────────────────────────────────
// هر پرسشی که ربات نتوانست جواب بدهد ثبت می‌شود و در پنل دیده می‌شود.
// مدیر با یک پاسخ، همان پرسش را برای همیشه حل می‌کند.
export async function logUnknown(question) {
  const text = String(question || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (text.length < 4) return;
  try {
    await prisma.botUnknown.upsert({
      where: { question: text },
      update: { count: { increment: 1 }, lastSeenAt: new Date(), answered: false },
      create: { question: text },
    });
  } catch { /* ثبت آماری، هرگز پاسخ را نمی‌شکند */ }
}

export async function resolveUnknown(question) {
  try {
    await prisma.botUnknown.updateMany({
      where: { question: String(question || '').slice(0, 300) },
      data: { answered: true },
    });
  } catch { /* بی‌اهمیت */ }
}

// ── ۶) گزینه‌های پیشنهادی ────────────────────────────────────────────
// پس از هر پاسخ، چند پرسش مرتبط پیشنهاد می‌شود تا بازدیدکننده بداند
// ربات چه چیزهایی را می‌داند و مجبور نباشد حدس بزند.
const SUGGESTION_BANK = {
  courses: ['هزینه دوره‌ها چقدر است؟', 'دوره غیرحضوری دارید؟'],
  register: ['چطور ثبت‌نام کنم؟', 'ثبت‌نام رایگان است؟'],
  price: ['دوره‌های حضوری چه‌هایی هستند؟', 'کتاب پنج سؤال طلایی چنده؟'],
  where: ['شماره تماس آموزشگاه چنده؟', 'کلاس‌ها کجا برگزار می‌شود؟'],
  audition: ['برای تست بازیگری چه لازم است؟', 'بدون سابقه هم می‌شود؟'],
  certificate: ['گواهی‌نامه چطور استعلام می‌شود؟'],
  online: ['دوره‌های غیرحضوری چطور است؟'],
  age: ['برای نوجوانان دوره دارید؟'],
  book: ['کتاب پنج سؤال طلایی چنده؟'],
  play: ['بازی سایت چیه؟', 'دوره‌ها چه‌هایی هستند؟'],
  actors: ['بانک بازیگران کجاست؟'],
  general: ['دوره‌های حضوری چه‌هایی هستند؟', 'آدرس شعبه‌ها کجاست؟', 'چطور ثبت‌نام کنم؟'],
};

export function suggestionsFor(intentKey = 'general', limit = 3) {
  const bank = SUGGESTION_BANK[intentKey] || SUGGESTION_BANK.general;
  const fallback = SUGGESTION_BANK.general;
  const out = [...bank];
  for (const item of fallback) {
    if (out.length >= limit) break;
    if (!out.includes(item)) out.push(item);
  }
  return out.slice(0, limit).map(tidy);
}
