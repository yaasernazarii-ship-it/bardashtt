// تولید هویت بصری کارت‌های «حوزه‌های فعالیت» صفحهٔ برداشت سینمای پارس.
// یک سیستم واحد: پس‌زمینهٔ تیره با هالهٔ شرابی، قاب طلایی نازک، شمارهٔ خدمت،
// و یک نقش خطی اختصاصی برای هر خدمت. همه از یک پالت و یک ضخامت خط می‌آیند تا
// هفت کارت کنار هم «یک مجموعه» دیده شوند، نه هفت تصویر جدا.
// خروجی: SVG (منبع، سبک) و WebP (برای نمایش، سئوی تصویر و اشتراک‌گذاری).
// اجرا: cd /var/www/bardasht-nextjs && node tools/generate-cinema-pars-cards.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const W = 800;
const H = 450;
const GOLD = '#c7a27d';

const outDir = path.join(process.cwd(), 'public', 'cinema-pars', 'services');

// نقش هر خدمت در فضای ۳۴۰×۲۶۰ سمت راست قاب.
const ART = {
  // ۱ — تولید فیلم و سریال: نوار فیلم با پرفوریشن
  'film-production': `
    <rect x="392" y="166" width="300" height="118" rx="8"/>
    <rect x="392" y="166" width="300" height="22" rx="8" fill="#c7a27d" fill-opacity="0.12" stroke="none"/>
    <rect x="392" y="262" width="300" height="22" rx="8" fill="#c7a27d" fill-opacity="0.12" stroke="none"/>
    ${Array.from({ length: 7 }, (_, i) => `<rect x="${408 + i * 40}" y="172" width="16" height="10" rx="2" fill="#c7a27d" fill-opacity="0.45" stroke="none"/>`).join('')}
    ${Array.from({ length: 7 }, (_, i) => `<rect x="${408 + i * 40}" y="268" width="16" height="10" rx="2" fill="#c7a27d" fill-opacity="0.45" stroke="none"/>`).join('')}
    <circle cx="466" cy="225" r="9" stroke-opacity="0.7"/>
    <circle cx="524" cy="225" r="9" stroke-opacity="0.45"/>
    <circle cx="582" cy="225" r="9" stroke-opacity="0.7"/>
    <line x1="620" y1="225" x2="656" y2="225" stroke-opacity="0.4"/>`,

  // ۲ — تیزر و ویدیوی تبلیغاتی: آنتن پخش با امواج
  'commercial': `
    <circle cx="452" cy="222" r="7" fill="#c7a27d" fill-opacity="0.9" stroke="none"/>
    <line x1="452" y1="229" x2="452" y2="312"/>
    <path d="M 418 312 L 486 312"/>
    <path d="M 484 196 A 44 44 0 0 1 484 248"/>
    <path d="M 516 172 A 74 74 0 0 1 516 272"/>
    <path d="M 548 148 A 104 104 0 0 1 548 296"/>
    <path d="M 580 124 A 134 134 0 0 1 580 320" stroke-opacity="0.55"/>`,

  // ۳ — موزیک‌ویدیو: موج صوتی
  'music-video': `
    ${Array.from({ length: 23 }, (_, i) => {
      const t = i / 22;
      const amp = Math.sin(t * Math.PI * 3.1) * 0.5 + 0.5;
      const h = 22 + amp * 148;
      const x = 380 + i * 15;
      return `<line x1="${x}" y1="${225 - h / 2}" x2="${x}" y2="${225 + h / 2}" stroke-width="5" stroke-opacity="${(0.42 + amp * 0.5).toFixed(2)}"/>`;
    }).join('')}`,

  // ۴ — مشاورهٔ حقوقی و اخذ مجوز: ترازو
  'legal-licensing': `
    <line x1="556" y1="148" x2="556" y2="304"/>
    <circle cx="556" cy="148" r="8"/>
    <line x1="470" y1="178" x2="642" y2="178"/>
    <path d="M 470 178 L 444 234 M 470 178 L 496 234 M 440 234 Q 470 266 500 234"/>
    <path d="M 642 178 L 616 234 M 642 178 L 668 234 M 612 234 Q 642 266 672 234"/>
    <line x1="512" y1="304" x2="600" y2="304"/>`,

  // ۵ — ارزیابی فیلم‌نامه: صفحهٔ متن
  'script-assessment': `
    <rect x="470" y="152" width="146" height="186" rx="8" transform="rotate(-7 543 245)" stroke-opacity="0.3"/>
    <rect x="498" y="140" width="160" height="200" rx="8" fill="#c7a27d" fill-opacity="0.05"/>
    ${Array.from({ length: 6 }, (_, i) => {
      const w = i % 3 === 2 ? 76 : 124;
      return `<line x1="522" y1="${172 + i * 27}" x2="${522 + w}" y2="${172 + i * 27}" stroke-opacity="0.55"/>`;
    }).join('')}
    <line x1="522" y1="316" x2="606" y2="316" stroke-opacity="0.35"/>`,

  // ۶ — امکان‌سنجی و بودجه‌بندی: نمودار با خط روند
  'budgeting': `
    <line x1="414" y1="318" x2="700" y2="318" stroke-opacity="0.45"/>
    <line x1="414" y1="318" x2="414" y2="148" stroke-opacity="0.45"/>
    ${[58, 104, 86, 146, 182].map((h, i) => `<rect x="${438 + i * 48}" y="${318 - h}" width="28" height="${h}" rx="4" fill="#c7a27d" fill-opacity="${(0.16 + i * 0.11).toFixed(2)}" stroke="none"/>`).join('')}
    <path d="M 452 296 L 500 252 L 548 266 L 596 200 L 644 168" stroke-width="2.6"/>`,

  // ۷ — روابط عمومی و مدیریت تصویر: مگافون با امواج
  'public-relations': `
    <path d="M 424 250 L 498 212 L 498 288 L 424 250 Z"/>
    <rect x="404" y="238" width="24" height="24" rx="5"/>
    <line x1="432" y1="262" x2="446" y2="300" stroke-opacity="0.6"/>
    <path d="M 518 196 A 62 62 0 0 1 518 304"/>
    <path d="M 548 172 A 92 92 0 0 1 548 328"/>
    <path d="M 578 148 A 122 122 0 0 1 578 352" stroke-opacity="0.6"/>`,
};

const PLATES = [
  { slug: 'film-production', n: '01' },
  { slug: 'commercial', n: '02' },
  { slug: 'music-video', n: '03' },
  { slug: 'legal-licensing', n: '04' },
  { slug: 'script-assessment', n: '05' },
  { slug: 'budgeting', n: '06' },
  { slug: 'public-relations', n: '07' },
];

function plate(n, art) {
  const lines = Array.from({ length: 24 }, (_, i) => `<line x1="0" y1="${i * 18 + 9}" x2="${W}" y2="${i * 18 + 9}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1c171b"/>
      <stop offset="1" stop-color="#0d0b0e"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.76" cy="0.2" r="0.82">
      <stop offset="0" stop-color="#762d3d" stop-opacity="0.52"/>
      <stop offset="1" stop-color="#762d3d" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="360" y1="120" x2="760" y2="340">
      <stop offset="0" stop-color="#e6cfae"/>
      <stop offset="1" stop-color="#a67f5a"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <g stroke="#c7a27d" stroke-opacity="0.045" stroke-width="1">${lines}</g>
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="12" fill="none" stroke="#c7a27d" stroke-opacity="0.2"/>
  <g transform="translate(-58 0)" fill="none" stroke="url(#gold)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${art}</g>
  <g fill="none" stroke="${GOLD}" stroke-opacity="0.2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${numeral(n)}</g>
  <circle cx="${W - 52}" cy="52" r="3" fill="${GOLD}" fill-opacity="0.75"/>
  <line x1="${W - 98}" y1="52" x2="${W - 62}" y2="52" stroke="${GOLD}" stroke-opacity="0.45"/>
</svg>`;
}

// رقم‌ها با خط کشیده می‌شوند، نه با فونت: روی سرور هیچ فونتی نصب نیست و librsvg
// متن را خالی رندر می‌کرد. این سبک سگمنتی با زبان خطی خودِ طرح هم می‌خواند.
const NW = 26;
const NH = 42;
const GAP = 14;

function digit(d, x, y) {
  const w = NW;
  const h = NH;
  const m = h / 2;
  const p = (d2) => `<path d="${d2}"/>`;
  switch (d) {
    case '0': return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>`;
    case '1': return p(`M ${x + w * 0.5} ${y} L ${x + w * 0.5} ${y + h} M ${x + w * 0.28} ${y + h} L ${x + w * 0.72} ${y + h}`);
    case '2': return p(`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + m} L ${x} ${y + m} L ${x} ${y + h} L ${x + w} ${y + h}`);
    case '3': return p(`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} M ${x} ${y + m} L ${x + w} ${y + m}`);
    case '4': return p(`M ${x} ${y} L ${x} ${y + m} L ${x + w} ${y + m} M ${x + w} ${y} L ${x + w} ${y + h}`);
    case '5': return p(`M ${x + w} ${y} L ${x} ${y} L ${x} ${y + m} L ${x + w} ${y + m} L ${x + w} ${y + h} L ${x} ${y + h}`);
    case '6': return p(`M ${x + w} ${y} L ${x} ${y} L ${x} ${y + h} L ${x + w} ${y + h} L ${x + w} ${y + m} L ${x} ${y + m}`);
    case '7': return p(`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h}`);
    default: return '';
  }
}

function numeral(n) {
  const x0 = 52;
  const y0 = H - 48 - NH;
  return [...n].map((d, i) => digit(d, x0 + i * (NW + GAP), y0)).join('');
}

await mkdir(outDir, { recursive: true });

for (const p of PLATES) {
  const svg = plate(p.n, ART[p.slug]);
  const base = path.join(outDir, `cinema-pars-service-${p.slug}`);
  await writeFile(`${base}.svg`, svg, 'utf8');
  const webp = await sharp(Buffer.from(svg), { density: 150 })
    .resize(W, H)
    .webp({ quality: 86, effort: 6 })
    .toBuffer();
  await writeFile(`${base}.webp`, webp);
  console.log(`${p.slug}: svg ${svg.length}B, webp ${webp.length}B`);
}
