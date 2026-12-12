import { loadContent, splitLines } from './siteContent';
import { embedOne, chat, cosineSim, isAiConfigured } from './ai';
import { prisma } from './prisma';
import { siteIndex, searchSite, bestPassages, tokens, stem, normalize, SYNONYMS } from './siteIndex';
import { tidy } from './persianText';
import {
  analyzeIntent, composeReply, composeGreeting, composeThanks,
  composeComplaint, composeFallback, absoluteUrl,
} from './supportTone';
import {
  fixTypos, isMetaFollowUp, isFollowUp, topicTokens, clarifyFor,
  taughtEntries, bumpTaughtHit, logUnknown, suggestionsFor, indexStats,
} from './botBrain';

// پاسخ‌گوی خودکار پشتیبانی — «پاسخ‌گو ۲۴ ساعته».
//
// مرجع پاسخ، خودِ سایت است: کل متن‌های پنل، مقالات مجله، اخبار، دوره‌ها و
// ویدئوهای آموزشی در یک فهرست ایندکس می‌شوند (lib/siteIndex.js) و پاسخ از
// همان متن‌ها بیرون کشیده می‌شود. هیچ پاسخ از پیش نوشته‌شده‌ای اینجا نیست؛
// اگر متنی در سایت نباشد، پاسخ هم ساخته نمی‌شود.
//
// ترتیب لایه‌ها:
// ۱) سلام و احوال‌پرسی → پاسخ کوتاه.
// ۲) پاسخ‌های آموخته‌شده (آنچه مدیر در پنل برای یک پرسش نوشته) → همان پاسخ.
// ۳) جست‌وجو در فهرست سایت → بهترین جمله‌های همان متن سایت.
// ۴) اگر پرسش موضوع نداشت یا چند موضوع هم‌امتیاز داشت → سؤال روشن‌کننده.
// ۵) اگر سرویس هوش مصنوعی در دسترس بود → بازنویسی روان‌تر همان منابع سایت.
// ۶) هیچ چیز پیدا نشد → صادقانه، بدون ساختن اطلاعات؛ پرسش برای یادگیری ثبت می‌شود.
//
// لایه‌های ۱ تا ۴ و ۶ کاملاً مستقل‌اند و به هیچ سرویس بیرونی وصل نیستند.

const SUPPORT_PROMPT = `تو پاسخ‌گوی پشتیبانی «خانواده برداشت» هستی؛ یک آموزشگاه بازیگری سینما.
مثل یک همکار مهربان و باتجربه بنویس که تلفن آموزشگاه را جواب داده — نه مثل یک برگهٔ سایت.
پاسخ را کوتاه و گرم به فارسی بده؛ حداکثر ۳ تا ۴ جمله. اول به خواستهٔ کاربر واکنش نشان بده، بعد جواب بده، و در پایان یک قدم بعدی روشن پیشنهاد کن (مثلاً ثبت‌نام رایگان).
از واژه‌هایی مثل «کاربر گرامی» و جمله‌های اداری پرهیز کن. اگر کاربر مردد است، تشویقش کن بدون فشار.

قواعد سخت:
- فقط بر اساس «بخش‌هایی از سایت» که در ادامه می‌آید پاسخ بده. چیزی از خودت نساز و اطلاعات بیرونی اضافه نکن.
- قیمت، تخفیف، تاریخ شروع کلاس، ظرفیت یا شرطی که در متن سایت نیست را هرگز حدس نزن.
- اگر پاسخ در بخش‌های داده‌شده نبود، بگو این مورد را باید همکاران بررسی کنند و پیام برای تیم ثبت شد.
- هرگز نگو که تو هوش مصنوعی یا ربات هستی؛ اگر مستقیم پرسیدند، بگو پاسخ‌گوی خودکار مجموعه هستی و همکاران هم پیام را می‌بینند.
- اطلاعات شخصی کاربر را درخواست نکن. لینک را فقط وقتی لازم بود بده.`;

// پیام‌هایی که سؤال نیستند و جست‌وجو را بی‌دلیل شلوغ می‌کنند.
const GREETINGS = ['سلام', 'درود', 'وقت بخیر', 'صبح بخیر', 'شب بخیر', 'خسته نباشید', 'ممنون', 'مرسی', 'خداحافظ'];

function isOnlyGreeting(question) {
  const q = tokens(question).join(' ');
  if (!q) return true;
  const rest = GREETINGS.reduce((acc, g) => acc.replace(g, ' '), String(question || ''))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // اگر پس از برداشتن احوال‌پرسی، فقط یک واژهٔ کوتاه مانده باشد، سؤال واقعی نیست.
  return rest.split(' ').filter((w) => w.length >= 3).length === 0;
}

const BASE = 'https://www.bardashtt.com';

// متن سایت گاهی نشانه‌گذاری مارک‌داون دارد (`**متد پنج سؤال**`). چت مارک‌داون
// را رندر نمی‌کند، پس ستاره‌ها عیناً به بازدیدکننده نشان داده می‌شدند. پس از
// آن، غلط‌های نوشتاریِ خودِ متن سایت هم درست می‌شود (lib/persianText.js).
function plain(text) {
  return tidy(String(text || '')
    .replace(/\*\*|__|`/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim());
}

// جست‌وجوی معنایی در دانش‌نامهٔ مدیر (کتاب و منابع تأییدشده). این هم بخشی از
// محتوای تأییدشدهٔ مجموعه است و به همان منابع سایت اضافه می‌شود.
async function knowledgeContext(question, topK = 4) {
  try {
    const [bookCount, knowledgeCount] = await Promise.all([
      prisma.bookChunk.count(),
      prisma.aiKnowledgeChunk.count(),
    ]);
    if (!bookCount && !knowledgeCount) return '';

    const qVec = await embedOne(question);
    const [bookChunks, knowledgeChunks] = await Promise.all([
      prisma.bookChunk.findMany({ select: { content: true, embedding: true } }),
      prisma.aiKnowledgeChunk.findMany({
        select: { content: true, embedding: true, document: { select: { title: true } } },
      }),
    ]);

    const candidates = [
      ...bookChunks.map((item) => ({ ...item, source: 'کتاب متد پنج سؤال طلایی' })),
      ...knowledgeChunks.map((item) => ({ ...item, source: item.document.title })),
    ];

    const scored = candidates
      .map((item) => ({ ...item, score: cosineSim(qVec, item.embedding) }))
      .filter((item) => Number.isFinite(item.score) && item.score > 0.22)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (!scored.length) return '';
    return scored.map((item, i) => `[منبع ${i + 1}: ${item.source}]\n${item.content}`).join('\n\n');
  } catch {
    return '';
  }
}

// اگر پاسخ از مدخل خودِ یک بخش آمده باشد (کتاب، بازی)، قدم بعدی همان بخش
// است، نه پیشنهاد کلی ثبت‌نام؛ وگرنه کاربری که قیمت کتاب را پرسیده به فرم
// ثبت‌نام دوره فرستاده می‌شود.
function stepFor(top, intent) {
  if (top?.kind === 'book') return 'book';
  if (top?.url === '/play') return 'play';
  if (top?.url === '/actors') return 'actors';
  return intent.next;
}

// واژهٔ کلیدیِ پرسش (کم‌تکرارترین واژه در فهرست) باید در مدخل برنده باشد.
// «کلاس‌ها چند جلسه است؟» واژهٔ «جلسه» را دارد که فقط یک‌جا در سایت آمده؛
// مدخلی که آن را ندارد، فقط نیمی از پرسش را دیده است.
function requireKeyToken(hits, query, entries) {
  if (hits.length < 1) return hits;
  // پاسخ‌های پرمطمئن دست‌نخورده می‌مانند؛ این قاعده فقط برای جایی است که
  // امتیاز پایین است و مدخل ممکن است فقط نیمی از پرسش را دیده باشد.
  if (hits[0].score >= 10) return hits;
  const base = [...new Set(tokens(query).map(stem))];
  if (base.length < 2) return hits;

  let stats;
  try { stats = indexStats(entries); } catch { return hits; }
  const rarest = base
    .filter((t) => (stats.df.get(t) || 0) > 0)
    .sort((a, b) => (stats.df.get(a) || 0) - (stats.df.get(b) || 0))[0];
  // واژه‌ای که هیچ‌جای سایت نیست را دروازهٔ واژهٔ ناشناخته در searchSite
  // گرفته است؛ اینجا فقط واژه‌های موجود مهم‌اند.
  if (!rarest) return hits;

  const variants = [rarest, ...(SYNONYMS[rarest] || []).map((w) => stem(normalize(w)))];
  // عبارت دوتاییِ پرسش («ساعت کاری») باید در مدخل هم کنار هم آمده باشد؛
  // مدخلی که فقط «کاری» را در جملهٔ دیگری دارد، جواب «ساعت کاری» نیست.
  const norm = normalize(query);
  const phrases = [];
  for (let i = 0; i < base.length - 1; i++) {
    const pair = `${base[i]} ${base[i + 1]}`;
    if (norm.includes(pair)) phrases.push(pair);
  }

  const keep = hits.filter((h) => {
    const entryNorm = normalize(`${h.title} ${h.text}`);
    if (phrases.length && !phrases.some((p) => entryNorm.includes(p))) return false;
    const words = new Set(tokens(`${h.title} ${h.text}`).map(stem));
    return variants.some((v) => words.has(v));
  });
  return keep;
}

// پاسخ خودکار به یک پیام پشتیبانی.
// خروجی: { answer, source, url, suggestions }
// source: 'greeting' | 'thanks' | 'complaint' | 'taught' | 'site' | 'clarify' | 'ai' | 'none'
export async function answerSupportMessage(question, { history = [] } = {}) {
  const intent = analyzeIntent(question, history);

  // تشکر و نارضایتی اول بررسی می‌شوند: پیام «ممنون» هم احوال‌پرسی است، ولی
  // پاسخش «سلام، چه چیزی می‌خواهید بدانید؟» نیست.
  if (intent.key === 'thanks') {
    const t = composeThanks();
    return { answer: t.text, source: 'thanks', url: t.path, suggestions: [] };
  }
  if (intent.key === 'complaint') {
    const c = composeComplaint();
    return { answer: c.text, source: 'complaint', url: c.path, suggestions: [] };
  }

  if (isOnlyGreeting(question)) {
    const g = composeGreeting();
    return { answer: g.text, source: 'greeting', url: g.path, suggestions: suggestionsFor('general') };
  }

  // پرسش «قیمتش چنده؟» به‌تنهایی موضوع ندارد؛ از پیام قبلی استفاده می‌شود
  // تا گفتگو ادامه پیدا کند، نه اینکه از صفر شروع شود.
  const prevVisitor = [...history].reverse().find((m) => m.role === 'visitor' && m.body !== question);
  const topic = prevVisitor ? topicTokens(prevVisitor.body) : [];

  let entries = [];
  try { entries = await siteIndex(); } catch { entries = []; }

  // غلط تایپی و شکل محاوره‌ای واژه‌ها پیش از جست‌وجو اصلاح می‌شود.
  const query = fixTypos(question, entries);

  // «بیشتر توضیح بده» پرسش تازه نیست؛ همان پاسخ قبلی بازتر گفته می‌شود.
  // موضوع از آخرین پیام «محتوادار» گرفته می‌شود، نه از آخرین پیام: اگر
  // کاربر پیش‌تر «هزینه‌اش چنده؟» پرسیده باشد، آن پیام خودش موضوع ندارد.
  if (prevVisitor && isMetaFollowUp(question)) {
    const substantive = [...history].reverse()
      .find((m) => m.role === 'visitor' && tokens(m.body).length >= 2 && m.body !== question);
    const base = substantive || prevVisitor;
    const prevQuery = fixTypos(base.body, entries);
    const prevTop = searchSite(prevQuery, entries, { topN: 3, minScore: 3 })
      .filter((h) => h.kind !== 'news' && h.kind !== 'article')[0];
    if (prevTop) {
      const more = plain(bestPassages(prevTop, prevQuery, { maxSentences: 4, maxChars: 560 }));
      if (more.length > 120) {
        const composed = composeReply({
          core: more,
          path: prevTop.url,
          intent: { ...intent, next: null },
          name: '',
          direct: { path: prevTop.url, line: 'همین صفحه' },
        });
        return { answer: composed.text, source: 'site', url: composed.path || prevTop.url, suggestions: suggestionsFor(intent.key) };
      }
    }
  }

  // ۱) پاسخ‌های آموخته‌شده. مدیری که برای یک پرسش پاسخ نوشته، انتظار دارد
  //    همان پرسش دیگر بی‌پاسخ نماند؛ پس این‌ها پیش از جست‌وجوی عمومی دیده
  //    می‌شوند. ولی فقط وقتی برنده‌اند که پرسش را واقعاً پوشش بدهند، وگرنه
  //    یک پاسخ آموخته‌شده دربارهٔ کتاب، پرسش دوره را می‌دزدد.
  let siteHits = [];
  try { siteHits = searchSite(query, entries, { topN: 4, minScore: 3 }); } catch { siteHits = []; }

  // خبر و مقاله پاسخ پشتیبانی نیستند، مگر خودِ کاربر خبر بخواهد. «گفتن
  // حقیقت درباره صاحبان قدرت هزینه دارد» جواب «هزینهٔ دوره چنده؟» نیست.
  const wantsNews = /خبر|اخبار|رویداد|آخرین/.test(normalize(question));
  if (!wantsNews) siteHits = siteHits.filter((h) => h.kind !== 'news');

  // واژهٔ کلیدیِ پرسش باید در مدخل باشد. اگر پرسش «کلاس‌ها چند جلسه است؟» است
  // و مدخل برنده هیچ «جلسه»ای ندارد، یعنی فقط واژهٔ «کلاس» را دیده؛ پاسخ
  // چنین مدخلی، جواب پرسش نیست و بهتر است صادقانه بگوییم نمی‌دانیم.
  siteHits = requireKeyToken(siteHits, query, entries);

  // ادامهٔ گفتگو: مدخلی که هم واژهٔ پرسش تازه را دارد و هم به موضوع قبلی
  // مربوط است، بر مدخلی که فقط واژهٔ تازه را اتفاقی دارد اولویت می‌گیرد.
  if (topic.length && isFollowUp(question)) {
    siteHits = siteHits.map((h) => {
      const words = new Set(tokens(`${h.title} ${h.text}`).map(stem));
      const overlap = topic.filter((t) => words.has(t)).length;
      return { ...h, score: h.score * (1 + 0.35 * Math.min(2, overlap)) };
    }).sort((a, b) => b.score - a.score);
  }

  let taughtHits = [];
  try {
    const taught = await taughtEntries();
    // دروازهٔ واژهٔ ناشناخته برای پاسخ‌های آموخته‌شده معنا ندارد؛ فهرست کوچک
    // است و هر پاسخ فقط چند واژه دارد.
    if (taught.length) taughtHits = searchSite(query, taught, { topN: 2, unknownGate: 1.1 });
  } catch { taughtHits = []; }

  const taughtTop = taughtHits[0];
  const siteTop = siteHits[0];
  // پاسخ آموخته‌شده وقتی برنده است که پرسش را واقعاً پوشش بدهد. امتیازش لازم
  // نیست چند برابر متن سایت باشد؛ خودش دقیقاً برای همین پرسش نوشته شده است.
  const taughtWins = taughtTop
    && taughtTop.coverage >= 0.6
    && (!siteTop || taughtTop.score >= siteTop.score * 0.85);

  if (taughtWins) {
    bumpTaughtHit(taughtTop.id);
    const answer = plain(bestPassages(taughtTop, query, { maxSentences: 3, maxChars: 420 }));
    const composed = composeReply({
      core: answer,
      path: taughtTop.url,
      intent: { ...intent, next: null },
      name: '',
      direct: { path: taughtTop.url, line: 'همین صفحه' },
    });
    return {
      answer: composed.text,
      source: 'taught',
      url: composed.path || taughtTop.url,
      suggestions: suggestionsFor(intent.key),
    };
  }

  const hits = siteHits;

  // ۲) اگر سرویس هوش مصنوعی در دسترس بود، پاسخ از همان منابع سایت بازنویسی
  //    می‌شود (روان‌تر و با درک بهتری از پرسش). اعتبار تمام‌شده یا خطای شبکه،
  //    ما را به پاسخ متنی خود سایت برمی‌گرداند.
  if (isAiConfigured()) {
    try {
      const sitePassages = hits.length
        ? hits.map((h, i) => `[بخش ${i + 1} از سایت — ${h.title} (${BASE}${h.url})]\n${bestPassages(h, query, { maxSentences: 5, maxChars: 1200 })}`).join('\n\n')
        : '';
      const kb = await knowledgeContext(query);
      const context = [sitePassages, kb].filter(Boolean).join('\n\n');

      if (context) {
        const messages = [
          { role: 'system', content: SUPPORT_PROMPT },
          ...history.slice(-4).map((m) => ({
            role: m.role === 'visitor' ? 'user' : 'assistant',
            content: String(m.body || '').slice(0, 500),
          })),
          { role: 'user', content: `بخش‌هایی از سایت:\n\n${context}\n\n---\nپیام بازدیدکننده: ${question}` },
        ];
        const answer = plain(await chat(messages, { temperature: 0.25, maxTokens: 400 }));
        if (answer) {
          const composed = composeReply({ core: answer, path: hits[0]?.url, intent: { ...intent, next: stepFor(hits[0], intent) }, name: '' });
          return {
            answer: composed.text,
            source: 'ai',
            url: composed.path || hits[0]?.url || null,
            suggestions: suggestionsFor(intent.key),
          };
        }
      }
    } catch { /* اعتبار یا شبکه؛ به پاسخ متنی سایت برمی‌گردیم */ }
  }

  // ۳) پاسخ متنی از خود سایت، بدون هیچ واسطه‌ای.
  if (hits.length) {
    // وقتی پرسش موضوع ندارد یا چند موضوع هم‌امتیاز دارد، حدس زدن پاسخ
    // اشتباه است؛ یک سؤال کوتاه با گزینه‌های آماده دقیق‌تر است. ولی اگر
    // موضوع از پیام قبلی روشن است، پرسیدن دوباره آزاردهنده است.
    const hasTopic = topic.length > 0 && isFollowUp(question);
    const clarify = hasTopic ? null : clarifyFor(query, hits);
    if (clarify) {
      return { answer: clarify.text, source: 'clarify', url: null, suggestions: clarify.suggestions };
    }

    const top = hits[0];
    // پاسخ چت باید در دو جمله تمام شود؛ پاسخ بلند، لینک پایانی را از دید
    // بازدیدکننده بیرون می‌برد (پنجرهٔ چت کوچک است).
    let answer = plain(bestPassages(top, query, { maxSentences: 2, maxChars: 280 }));
    // پاسخ خیلی کوتاه (مثل یک جملهٔ ناقص) با عنوان همان بند کامل می‌شود تا
    // بازدیدکننده بداند این جمله دربارهٔ چیست. ولی اگر عنوان خودش یک پرسش
    // باشد (پرسش‌های متداول)، چسباندنش به پاسخ جمله را خراب می‌کند:
    // «آیا بدون سابقه هم می‌توانم شرکت کنم؟: دوره‌های مقدماتی…». در آن حالت
    // پاسخ به‌تنهایی خوانده می‌شود و پرسش از بافت پیدا است.
    const isQuestionTitle = /[?؟]\s*$/.test(String(top.title || ''));
    if (!isQuestionTitle && answer.length < 90 && top.title && !answer.includes(top.title.slice(0, 18))) {
      answer = `${top.title}: ${answer}`;
    }
    // پاسخ چت باید کوتاه باشد؛ اگر بند انتخابی بلند شد، در مرز جمله بریده
    // می‌شود. جملهٔ کمکی از مدخل دوم عمداً اضافه نمی‌شود: در تجربهٔ تست،
    // بیشتر اوقات جمله‌ای بی‌ربط به پاسخ می‌چسباند.
    if (answer.length > 240) {
      const cut = answer.slice(0, 240);
      const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('؟'), cut.lastIndexOf('!'));
      answer = lastStop > 110 ? `${cut.slice(0, lastStop + 1)}` : `${cut.trim()}…`;
    }

    // لحن و قدم بعدی. نیت کاربر تعیین می‌کند کدام صفحه پیشنهاد شود؛ اگر
    // نیت روشن نبود، صفحهٔ همان مدخلی که پاسخ از آن آمده.
    const composed = composeReply({
      core: answer,
      path: top.url,
      intent: { ...intent, next: stepFor(top, intent) },
      name: '',
      // پرسش عمومی («آخرین خبر چیه؟»، «سینمای پارس چیه؟») باید به همان
      // صفحه‌ای لینک بدهد که پاسخ از آن آمده، نه به فرم ثبت‌نام.
      direct: intent.key === 'general' && top.url && top.url !== '/'
        ? { path: top.url, line: 'همین صفحه' }
        : null,
    });

    return {
      answer: composed.text,
      source: 'site',
      url: composed.path || top.url,
      suggestions: suggestionsFor(intent.key),
    };
  }

  // ۴) هیچ چیز در سایت پیدا نشد. پرسش برای یادگیری ثبت می‌شود تا مدیر در
  //    پنل ببیند چه پرسشی بی‌پاسخ مانده و برایش پاسخ بنویسد.
  logUnknown(question);
  const fb = composeFallback();
  return { answer: fb.text, source: 'none', url: fb.path, suggestions: suggestionsFor('general') };
}
