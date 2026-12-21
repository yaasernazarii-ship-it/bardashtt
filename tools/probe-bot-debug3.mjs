import { siteIndex, searchSite, tokens, stem } from './lib/siteIndex.js';

const entries = await siteIndex();
const df = new Map();
for (const e of entries) for (const w of new Set(tokens(`${e.title} ${e.text}`).map(stem))) df.set(w, (df.get(w) || 0) + 1);
for (const w of ['سن', 'سنی', 'ساله', 'سالشه', 'جدید', 'حضوری', 'هزینه', 'دوره']) console.log(`df(${w}) = ${df.get(w) || 0}`);

const prev = 'دوره‌های حضوری چه‌هایی هستند؟';
const prevTop = searchSite(prev, entries, { topN: 1 })[0];
console.log('\nprev top:', prevTop?.url, prevTop?.title, prevTop?.score?.toFixed(1));
const siblings = entries.filter((e) => e.url === prevTop.url);
console.log('siblings:', siblings.length);
console.log('sibling hits for هزینه:', searchSite('هزینه اش چنده', siblings, { topN: 3 }).map((h) => `${h.score.toFixed(1)} ${h.url} :: ${String(h.title).slice(0, 50)}`));
console.log('all hits for هزینه:', searchSite('هزینه اش چنده', entries, { topN: 3 }).map((h) => `${h.score.toFixed(1)} ${h.url} :: ${String(h.title).slice(0, 50)}`));

console.log('\n-- courses entries with price --');
for (const e of entries.filter((x) => x.kind === 'course').slice(0, 6)) console.log(e.url, '::', String(e.text).slice(0, 90).replace(/\n/g, ' '));
await (await import('./lib/prisma.js')).prisma.$disconnect();
