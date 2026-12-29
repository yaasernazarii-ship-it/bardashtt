import { siteIndex, searchSite, tokens, stem } from './lib/siteIndex.js';
import { fixTypos } from './lib/botBrain.js';

const entries = await siteIndex();
const df = new Map();
for (const e of entries) for (const w of new Set(tokens(`${e.title} ${e.text}`).map(stem))) df.set(w, (df.get(w) || 0) + 1);

const qs = ['آدرس آموزشگاه کجاست؟', 'قیمت کتاب متد پنج سوال طلایی چنده؟', 'این بازی جدید سایت چیه؟', 'دخترم ۱۲ سالشه می‌تونم ثبت‌نامش کنم؟', 'ثبت‌نام رایگانه؟', 'کلاس ها چند جلسه اس', 'ساعت کاری آموزشگاه چنده؟', 'گواهی‌نامه چطور استعلام می‌شه؟', 'برای تست بازیگری چه لازمه؟', 'استادها کی هستن؟'];
for (const q of qs) {
  const fixed = fixTypos(q, entries);
  const bt = [...new Set(tokens(fixed).map(stem))];
  const rarest = bt.slice().sort((a, b) => (df.get(a) || 0) - (df.get(b) || 0))[0];
  const top = searchSite(fixed, entries, { topN: 1, minScore: 3 })[0];
  const has = top ? new Set(tokens(`${top.title} ${top.text}`).map(stem)).has(rarest) : false;
  console.log(`${q}\n   tokens=${bt.map((t) => `${t}:${df.get(t) || 0}`).join(',')} rarest=${rarest} top=${top?.url || 'NONE'} hasRarest=${has} score=${top?.score?.toFixed(1)}`);
}
console.log('df(جلسه)=', df.get('جلسه'));
await (await import('./lib/prisma.js')).prisma.$disconnect();
