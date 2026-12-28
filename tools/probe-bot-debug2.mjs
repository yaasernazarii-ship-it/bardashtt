import { siteIndex, searchSite, tokens, normalize, stem } from './lib/siteIndex.js';
import { fixTypos } from './lib/botBrain.js';

const entries = await siteIndex();
const df = new Map();
for (const e of entries) {
  for (const w of new Set(tokens(`${e.title} ${e.text}`).map(stem))) df.set(w, (df.get(w) || 0) + 1);
}

for (const q of ['کلاس ها چند جلسه اس', 'هزینه‌اش چنده؟', 'بیشتر توضیح بده', 'استادها کی هستن؟', 'دخترم ۱۲ سالشه می‌تونم ثبت‌نامش کنم؟', 'ساعت کاری آموزشگاه چنده؟', 'این بازی جدید سایت چیه؟']) {
  const fixed = fixTypos(q, entries);
  console.log(`\n▸ ${q}  →  ${fixed}`);
  console.log('  tokens:', tokens(fixed).map((t) => `${t}(df=${df.get(stem(t)) || 0})`).join(' '));
  for (const h of searchSite(fixed, entries, { topN: 3 })) {
    console.log(`   ${h.score.toFixed(2)} cov=${h.coverage.toFixed(2)} ${h.url} :: ${String(h.title).slice(0, 46)}`);
  }
  console.log('   -- combined with prev:', searchSite(`دوره‌های حضوری چه‌هایی هستند؟ ${q}`, entries, { topN: 2 }).map((h) => `${h.score.toFixed(1)} ${h.url}`).join(' | '));
}
await (await import('./lib/prisma.js')).prisma.$disconnect();
