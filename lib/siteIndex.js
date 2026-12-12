import { prisma } from './prisma';
import { CONTENT_GROUPS, loadContent } from './siteContent';

// فهرست قابل جست‌وجوی کل محتوای سایت.
//
// هدف: پاسخ‌گوی پشتیبانی و هر مصرف‌کنندهٔ دیگری، پاسخ را از خودِ متن‌های سایت
// بسازد، نه از چند پاسخ از پیش نوشته‌شده. هر مدخل یک تکه متن واقعی سایت است
// با عنوان و آدرس صفحه‌اش، تا پاسخ هم قابل استناد باشد و هم قابل بررسی.
//
// منابع: متن‌های پنل (رجیستری محتوا)، مقالات مجله با متن کامل، اخبار با خلاصه،
// دوره‌های منتشرشده و عنوان ویدئوهای آموزشی.
// عمداً تصاویر و فیلدهای متادیتا کنار گذاشته می‌شوند؛ چیزی به پاسخ اضافه نمی‌کنند.

const TTL_MS = 5 * 60 * 1000;
let cache = { at: 0, entries: [] };

// نگاشت پیشوند کلید محتوا به صفحه‌ای که آن متن در آن دیده می‌شود.
// برای اینکه پاسخ‌گو بتواند لینک بدهد، نه فقط متن.
const PAGE_BY_PREFIX = [
  ['home.', '/'],
  ['about.', '/about'],
  ['courses.', '/courses'],
  ['online.', '/online-learning'],
  ['faq.', '/faq'],
  ['actors.', '/actors'],
  ['blog.', '/blog'],
  ['news.', '/news'],
  ['growthPath.', '/growth-path'],
  ['cp.', '/cinema-pars'],
  ['contact.', '/faq'],
  ['footer.', '/'],
  ['nav.', '/'],
  ['register.', '/register'],
  ['audition.', '/audition'],
  ['verify.', '/verify'],
];

// کلیدهایی که متن قابل پاسخ نیستند: متادیتا، رسانه و قالب‌های پیامکی.
// قالب‌های پیامک (مثل «{نام} عزیز…») جای‌گذار دارند و اگر وارد فهرست شوند،
// عیناً به بازدیدکننده نشان داده می‌شوند؛ پس کلیدهای sms و هر متن جای‌گذاردار
// کنار گذاشته می‌شوند.
const SKIP_KEY = /(?:^seo\.|image|logo|slide|bgimage|photo|slides|videoUrl|href|templateId|enabled|sms|placeholder|label$|hint$)/i;
const HAS_PLACEHOLDER = /\{[^}]{1,24}\}/;

function looksLikeTemplate(text) {
  return HAS_PLACEHOLDER.test(String(text || ''));
}

function pageFor(key) {
  for (const [prefix, url] of PAGE_BY_PREFIX) {
    if (key.startsWith(prefix)) return url;
  }
  return '/';
}

// «متن‌های پنل» را به مدخل تبدیل می‌کند. هر فیلد یک مدخل جدا می‌شود تا جست‌وجو
// دقیق‌تر باشد؛ ولی عنوان گروه و برچسب فیلد هم با متن می‌آید تا واژه‌های
// پرسش با آن‌ها هم تطبیق پیدا کند.
async function contentEntries(t) {
  const out = [];
  for (const group of CONTENT_GROUPS) {
    for (const field of group.fields || []) {
      if (!field?.key || SKIP_KEY.test(field.key)) continue;
      if (field.type === 'image' || field.type === 'images') continue;

      let value = '';
      try { value = String(t(field.key) || ''); } catch { value = ''; }
      value = value.trim();
      // برچسب، عنوان و دکمه پاسخ نیستند؛ فقط یک تیتر کوتاه‌اند و اگر وارد
      // فهرست شوند، در برابر پرسش‌های کوتاه برنده می‌شوند و پاسخ بی‌محتوا می‌دهند.
      const labelText = String(field.label || '');
      if (/برچسب|عنوان|دکمه|زیرنویس|^نام /.test(labelText)) continue;

      if (value.length < 25) continue;
      // مدخلی که فقط رقم یا نشانه است (مثل شمارهٔ تلفن تنها) به‌تنهایی پاسخ
      // نیست؛ جمله‌ای که شماره را در متن دارد مفیدتر است.
      if (!/[\p{L}]{3,}/u.test(value)) continue;
      if (looksLikeTemplate(value)) continue;

      const url = pageFor(field.key);
      const lines = value.split('\n').map((l) => l.trim()).filter(Boolean);

      // فیلدهای فهرستی به شکل «عنوان | توضیح» یا «سؤال | پاسخ» هستند. شکستن‌شان
      // به مدخل‌های جدا دو فایده دارد: عنوان پرسش خودش قابل تطبیق می‌شود و
      // پاسخ فقط از همان بند می‌آید، نه از کل فهرست.
      const pairs = lines
        .map((line) => {
          const i = line.indexOf('|');
          if (i < 0) return null;
          const title = line.slice(0, i).trim();
          const body = line.slice(i + 1).trim();
          return title && body && body.length >= 12 ? { title, body } : null;
        })
        .filter(Boolean);

      if (pairs.length >= 2) {
        pairs.forEach((pair, i) => {
          if (looksLikeTemplate(pair.body)) return;
          out.push({
            id: `c:${field.key}#${i}`,
            kind: 'content',
            title: pair.title,
            text: pair.body,
            url,
          });
        });
        continue;
      }

      out.push({
        id: `c:${field.key}`,
        kind: 'content',
        title: `${group.title} — ${field.label || field.key}`,
        text: value,
        url,
      });
    }
  }
  return out;
}

// تماس و نشانی از کلیدهای کوتاه رجیستری ساخته می‌شود. این‌ها به‌تنهایی از
// فیلتر طول رد می‌شوند، ولی مهم‌ترین پرسش‌های پشتیبانی‌اند؛ پس یک مدخل
// یکپارچه از آن‌ها ساخته می‌شود.
function contactEntry(t) {
  if (!t) return null;
  const read = (key) => { try { return String(t(key) || '').trim(); } catch { return ''; } };
  const phone = read('contact.phone') || read('nav.support.phoneText') || read('footer.phone');
  const tehran = read('contact.tehranAddress');
  const mazandaran = read('contact.mazandaranAddress');
  const parts = [
    phone ? `شمارهٔ تماس: ${phone}` : '',
    tehran ? `نشانی شعبهٔ تهران: ${tehran}` : '',
    mazandaran ? `نشانی شعبهٔ مازندران: ${mazandaran}` : '',
  ].filter(Boolean);
  if (!parts.length) return null;
  return {
    id: 'c:contact',
    kind: 'content',
    title: 'تماس با ما و نشانی شعبه‌ها',
    text: parts.join(' — '),
    url: '/faq',
  };
}

async function postEntries() {
  try {
    const rows = await prisma.post.findMany({
      where: { published: true, section: { in: ['blog', 'news'] } },
      orderBy: [{ publishAt: 'desc' }, { createdAt: 'desc' }],
      select: { title: true, slug: true, section: true, excerpt: true, body: true },
    });

    return rows.map((p) => ({
      id: `p:${p.slug}`,
      kind: p.section === 'blog' ? 'article' : 'news',
      title: String(p.title || '').replace(/\s*[|｜]\s*برداشت\s*$/u, '').trim(),
      // متن کامل مقاله؛ برای خبر فقط خلاصه تا فهرست بی‌دلیل بزرگ نشود.
      text: p.section === 'blog'
        ? `${p.excerpt ? `${p.excerpt}\n` : ''}${p.body || ''}`.slice(0, 6000)
        : `${p.excerpt || ''}`.slice(0, 600),
      url: `/${p.section}/${p.slug}`,
    })).filter((e) => e.text.trim().length > 20);
  } catch {
    return [];
  }
}

async function courseEntries() {
  try {
    const rows = await prisma.course.findMany({
      where: { published: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      select: { title: true, slug: true, description: true, price: true },
    });
    return rows.map((c) => ({
      id: `co:${c.slug}`,
      kind: 'course',
      title: c.title,
      text: `${c.description || ''}\nهزینه: ${c.price === 0 ? 'رایگان' : `${c.price} تومان`}`.trim(),
      url: `/online-learning/${c.slug}`,
    }));
  } catch {
    return [];
  }
}

async function videoEntries() {
  try {
    const rows = await prisma.learningVideo.findMany({
      where: { published: true },
      select: { title: true },
    });
    return rows.map((v) => ({
      id: `v:${v.title}`,
      kind: 'video',
      title: v.title,
      text: `ویدئوی آموزشی کوتاه: ${v.title}`,
      url: '/online-learning',
    }));
  } catch {
    return [];
  }
}

// فهرست کامل. با TTL کوتاه کش می‌شود تا هر پیام چت سه کوئری دیتابیس نزند،
// ولی تغییر محتوا در پنل هم دیرتر از پنج دقیقه در پاسخ‌ها دیده شود.
export async function siteIndex({ force = false } = {}) {
  const now = Date.now();
  if (!force && cache.entries.length && now - cache.at < TTL_MS) return cache.entries;

  let t = null;
  try { t = await loadContent(); } catch { t = null; }

  const [content, posts, courses, videos] = await Promise.all([
    contentEntries(t).catch(() => []),
    postEntries(),
    courseEntries(),
    videoEntries(),
  ]);

  const contact = contactEntry(t);
  const entries = [...content, ...(contact ? [contact] : []), ...posts, ...courses, ...videos];
  cache = { at: now, entries };
  return entries;
}

export function clearSiteIndex() {
  cache = { at: 0, entries: [] };
}

// ── جست‌وجو ─────────────────────────────────────────────────────────
export function normalize(text) {
  return String(text || '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    // «آنلاین» و «انلاین» باید یکی باشند؛ همین‌طور همزه‌ها.
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ی')
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const STOP = new Set([
  'و', 'در', 'به', 'از', 'که', 'این', 'آن', 'را', 'با', 'برای', 'است', 'هست',
  'می', 'شود', 'شده', 'کنم', 'کنید', 'چیست', 'چه', 'چطور', 'چگونه', 'آیا',
  'من', 'شما', 'ما', 'یک', 'هم', 'یا', 'تا', 'بر', 'اما', 'اگر', 'بود', 'باشد',
  'خود', 'درباره', 'مورد', 'لطفا', 'سلام', 'ببخشید', 'ممنون',
  // واژه‌های پرسشی و محاوره‌ای که در متن سایت نیستند و فقط امتیاز را
  // مصنوعی پایین می‌آورند؛ مفهوم‌شان در واژه‌های دیگر پرسش هست.
  'دارید', 'دارد', 'چنده', 'چقدر', 'چند', 'هستید', 'میشه', 'بشه',
  'میدید', 'میدنید', 'میگیرم', 'بگیرم', 'میکنید', 'میکنم', 'هستش', 'داره',
]);

export function tokens(text) {
  return normalize(text).split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
}

// ریشه‌یابی سبک: پسوندهای پرتکرار فارسی را می‌برد تا «ثبت‌نام» و «ثبت‌نامی»
// و «دوره» و «دوره‌ها» یکسان شمرده شوند.
function stem(word) {
  return word
    .replace(/(های|هایی|هایم|ها|هم|تان|شان|مان|یت|ات|اش|ام|ای)$/u, '')
    .replace(/(تر|ترین)$/u, '')
    || word;
}

function stemSet(list) {
  return new Set(list.map(stem));
}

// هم‌معنی‌های رایج کاربران. بازدیدکننده «مدرک» می‌نویسد و سایت «گواهی‌نامه»
// دارد؛ بدون این جدول، تطبیق واژه‌ای آن‌ها را به هم وصل نمی‌کند.
const SYNONYMS = {
  مدرک: ['گواهی', 'گواهینامه', 'مدرک'],
  گواهی: ['مدرک', 'گواهینامه'],
  قیمت: ['هزینه', 'شهریه', 'رایگان'],
  هزینه: ['قیمت', 'شهریه', 'رایگان'],
  تلفن: ['تماس', 'شماره'],
  شماره: ['تلفن', 'تماس'],
  ادرس: ['نشانی', 'شعبه', 'کجا'],
  کجا: ['نشانی', 'شعبه', 'ادرس', 'مکان', 'شهر', 'شهرها', 'کدام شهر'],
  نشانی: ['ادرس', 'شعبه'],
  انلاین: ['غیرحضوری', 'مجازی'],
  غیرحضوری: ['انلاین', 'مجازی'],
  ثبتنام: ['ثبت', 'عضویت'],
  نامنویسی: ['ثبتنام', 'عضویت'],
  استاد: ['مدرس', 'مربی'],
  مربی: ['مدرس', 'استاد'],
  کلاس: ['دوره', 'اموزش'],
  دوره: ['کلاس', 'اموزش'],
  ساعت: ['زمان', 'ساعت کاری'],
};

function expand(qTokens) {
  const out = new Set(qTokens);
  for (const t of qTokens) {
    const extra = SYNONYMS[t] || SYNONYMS[normalize(t)];
    if (extra) for (const e of extra) out.add(stem(normalize(e)));
  }
  return [...out];
}

// امتیازدهی BM25 سبک. ورودی: پرسش و فهرست مدخل‌ها.
export function searchSite(question, entries, { topN = 4, minScore = 1.2 } = {}) {
  const baseTokens = [...stemSet(tokens(question))];
  const qTokens = expand(baseTokens);
  // واژه‌های هم‌معنی وزن کمتری دارند: پرسش اصلی حرف اول را می‌زند.
  const isPrimary = new Set(baseTokens);
  if (!qTokens.length || !entries.length) return [];

  const df = new Map();
  for (const e of entries) {
    const seen = new Set(stemSet(tokens(`${e.title} ${e.text}`)));
    for (const w of qTokens) if (seen.has(w)) df.set(w, (df.get(w) || 0) + 1);
  }

  const N = entries.length;
  const scored = [];

  for (const e of entries) {
    const words = tokens(`${e.title} ${e.text}`);
    if (!words.length) continue;

    const titleStems = stemSet(tokens(e.title));
    const counts = new Map();
    for (const w of words) {
      const s = stem(w);
      counts.set(s, (counts.get(s) || 0) + 1);
    }

    let score = 0;
    let matched = 0;

    // هر واژهٔ اصلی پرسش با خودش و هم‌معنی‌هایش سنجیده می‌شود. اگر «کجا»
    // نوشته شده و مدخل «نشانی» دارد، همان یک تطبیق کامل حساب می‌شود؛ وگرنه
    // پرسش‌های طبیعی هرگز به پاسخ درست نمی‌رسیدند.
    for (const primary of baseTokens) {
      const variants = [primary, ...(SYNONYMS[primary] || []).map((w) => stem(normalize(w)))];
      let bestGain = 0;
      let hit = false;
      for (let vi = 0; vi < variants.length; vi++) {
        const v = variants[vi];
        const tf = counts.get(v) || 0;
        if (!tf) continue;
        hit = true;
        const idf = Math.log(1 + N / (1 + (df.get(v) || 0)));
        const titleBoost = titleStems.has(v) ? 2.4 : 1;
        // هم‌معنی نصف وزن واژهٔ اصلی را دارد.
        const weight = vi === 0 ? 1 : 0.6;
        // اشباع: تکرار زیاد یک واژه ارزش را خطی بالا نمی‌برد.
        const tfScore = tf / (tf + 1.4);
        bestGain = Math.max(bestGain, (1 + tfScore * 2.2) * idf * titleBoost * weight);
      }
      if (hit) {
        matched += 1;
        score += bestGain;
      }
    }
    if (!matched) continue;

    // پوشش: چه سهمی از واژه‌های پرسش در این مدخل هست. مدخلی که فقط یک واژهٔ
    // اتفاقی دارد نباید بر مدخلی که همهٔ واژه‌ها را دارد پیشی بگیرد.
    const coverage = matched / Math.max(1, baseTokens.length);
    score = score * (0.45 + coverage);

    // مدخلی که خودش پرسش است (پرسش‌های متداول) برای پرسش کاربر مناسب‌تر است.
    if (/[?؟]\s*$/.test(String(e.title || ''))) score *= 1.18;

    // تطبیق عبارت دوتایی: اگر دو واژهٔ پشت‌سرهم پرسش، در متن هم کنار هم آمده
    // باشد، نشانهٔ تطبیق واقعی است، نه اشتراک اتفاقی یک واژه.
    const qPhrase = normalize(question);
    for (let i = 0; i < baseTokens.length - 1; i++) {
      const phrase = `${baseTokens[i]} ${baseTokens[i + 1]}`;
      if (phrase.length > 7 && qPhrase.includes(phrase)) {
        const entryNorm = normalize(`${e.title} ${e.text}`);
        if (entryNorm.includes(phrase)) score *= 1.25;
      }
    }

    // جریمهٔ طول: مدخل‌های بسیار بلند نباید به‌خاطر حجم زیاد برنده شوند.
    score = score / Math.sqrt(1 + words.length / 260);

    // اولویت پاسخ مستقیم بر مقاله. کسی که در چت پشتیبانی «شماره تماس» را
    // می‌پرسد، جملهٔ کوتاه و دقیق می‌خواهد نه مقاله‌ای که واژه را چند بار
    // تکرار کرده. بدون این وزن، مقاله‌های بلند همیشه بر پرسش‌های متداول
    // پیشی می‌گرفتند.
    const KIND_WEIGHT = { content: 1, course: 1, video: 0.9, article: 0.55, news: 0.5 };
    score *= KIND_WEIGHT[e.kind] ?? 1;

    if (score > 0) scored.push({ ...e, score, coverage, matched });
  }

  return scored
    .filter((s) => s.score >= minScore && s.coverage >= 0.34)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

// بهترین جمله‌های مدخل را برمی‌گرداند؛ پاسخ باید از خود متن سایت باشد.
export function bestPassages(entry, question, { maxSentences = 3, maxChars = 620 } = {}) {
  const q = stemSet(tokens(question));
  const sentences = String(entry.text || '')
    .split(/(?<=[.!؟?؛])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24);

  if (!sentences.length) return String(entry.text || '').slice(0, maxChars);

  const ranked = sentences
    .map((s, i) => {
      const words = stemSet(tokens(s));
      let hits = 0;
      for (const w of q) if (words.has(w)) hits += 1;
      // جمله‌های ابتدایی متن معمولاً تعریف‌کننده‌اند؛ کمی وزن بیشتر.
      return { s, i, hits, weight: hits * 10 + Math.max(0, 4 - i) };
    })
    .sort((a, b) => b.weight - a.weight);

  const picked = [];
  let total = 0;
  for (const item of ranked) {
    if (picked.length >= maxSentences) break;
    if (total + item.s.length > maxChars && picked.length) break;
    picked.push(item);
    total += item.s.length;
  }

  // ترتیب اصلی متن حفظ می‌شود تا پاسخ پاره‌پاره خوانده نشود.
  picked.sort((a, b) => a.i - b.i);
  return picked.map((p) => p.s).join(' ');
}
