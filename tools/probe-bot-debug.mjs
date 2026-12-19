import { siteIndex, searchSite, tokens, normalize } from './lib/siteIndex.js';
import { fixTypos, taughtEntries, clearTaughtCache } from './lib/botBrain.js';
import { prisma } from './lib/prisma.js';

const qs = ['کلاس‌ها چند جلسه است؟', 'کلاس ها چند جلسه اس', 'هزینه‌اش چنده؟', 'استادها کی هستن؟', 'ثبت‌نام رایگانه؟'];

const entries = await siteIndex();
console.log('entries:', entries.length);

for (const q of qs) {
  const fixed = fixTypos(q, entries);
  console.log(`\n▸ ${q}`);
  console.log(`  fixed: ${fixed}`);
  console.log(`  tokens: ${tokens(q).join(',')} | fixed tokens: ${tokens(fixed).join(',')}`);
  const hits = searchSite(fixed, entries, { topN: 3 });
  for (const h of hits) console.log(`   ${h.score.toFixed(2)} cov=${h.coverage.toFixed(2)} [${h.kind}] ${String(h.title).slice(0, 50)} → ${h.url}`);
}

const taught = await prisma.botAnswer.create({
  data: { question: 'کلاس‌ها چند جلسه است؟', answer: 'هر دورهٔ حضوری ۱۲ جلسهٔ سه‌ساعته است.', url: '/courses' },
});
clearTaughtCache();
const t = await taughtEntries();
console.log('\ntaught rows:', t.length);
const th = searchSite(fixTypos('کلاس‌ها چند جلسه است؟', entries), t, { topN: 2 });
console.log('taught hits:', th.map((h) => ({ s: h.score.toFixed(2), cov: h.coverage, t: h.title })));
await prisma.botAnswer.delete({ where: { id: taught.id } });
await prisma.$disconnect();
