// ساخت PDF خوانا از یک فایل Markdown فارسی (راست‌به‌چپ) با فونت وزیرمتن.
//
// چرا این‌طور نوشته شده: pdfkit نه bidi کامل دارد و نه فاصلهٔ فارسی را درست
// نگه می‌دارد. آزمون‌ها نشان داد:
//   • با فاصلهٔ معمولی، فاصلهٔ بین بعضی کلمه‌های فارسی حذف می‌شود.
//   • با فاصلهٔ نشکن، کلمه‌های لاتین (ActorResume) برعکس می‌شوند.
//   • برعکس‌کردن دستی حروف، شکل‌دهی فارسی را خراب می‌کند.
// راه‌حل: هر کلمه جدا کشیده می‌شود و موقعیت افقی آن از راست محاسبه می‌شود.
// این‌طور فاصله و ترتیب کلمات کاملاً تحت کنترل ماست و pdfkit فقط شکل‌دهی درونِ
// هر کلمه را انجام می‌دهد (که درست کار می‌کند).
//
// اجرا: cd /var/www/bardasht-nextjs && node tools/render-doc-pdf.mjs <input.md> <output.pdf>
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node tools/render-doc-pdf.mjs <input.md> <output.pdf>');
  process.exit(1);
}

const FONT_DIR = path.join(process.cwd(), 'assets', 'fonts');
const regular = await readFile(path.join(FONT_DIR, 'Vazirmatn-Regular.ttf'));
const bold = await readFile(path.join(FONT_DIR, 'Vazirmatn-Bold.ttf'));

const md = await readFile(input, 'utf8');
const lines = md.split('\n');

const doc = new PDFDocument({
  size: 'A4',
  margin: 46,
  autoFirstPage: true,
  info: { Title: 'مستند کامل سیستم رزومه', Author: 'خانواده برداشت' },
});
const chunks = [];
doc.on('data', (c) => chunks.push(c));
const done = new Promise((resolve) => doc.on('end', resolve));

doc.registerFont('fa', regular);
doc.registerFont('fa-bold', bold);

const LEFT = doc.page.margins.left;
const RIGHT = doc.page.width - doc.page.margins.right;
const W = RIGHT - LEFT;
const SPACE = 4.2;

function pageBottom() {
  return doc.page.height - doc.page.margins.bottom;
}

// یک پاراگراف راست‌به‌چپ؛ هر کلمه جدا کشیده می‌شود.
function drawRtl(text, { font = 'fa', size = 9.4, color = '#262626', indent = 0, gapAfter = 3.2, bullet = null } = {}) {
  doc.font(font).fontSize(size).fillColor(color);

  const words = String(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;

  const lineHeight = size * 1.72;
  const maxWidth = W - indent;
  const rightEdge = RIGHT - indent;

  // شکستن به خطوط بر اساس عرض واقعی هر کلمه
  const rows = [];
  let row = [];
  let rowWidth = 0;
  for (const word of words) {
    const w = doc.widthOfString(word);
    const extra = row.length ? SPACE : 0;
    if (row.length && rowWidth + extra + w > maxWidth) {
      rows.push({ words: row, width: rowWidth });
      row = [word];
      rowWidth = w;
    } else {
      row.push(word);
      rowWidth += extra + w;
    }
  }
  if (row.length) rows.push({ words: row, width: rowWidth });

  rows.forEach((r, index) => {
    if (doc.y + lineHeight > pageBottom()) doc.addPage();
    const y = doc.y;
    let x = rightEdge;
    if (index === 0 && bullet) {
      doc.font(font).fontSize(size).fillColor(color);
      doc.text(bullet, LEFT + indent, y, { lineBreak: false });
    }
    for (const word of r.words) {
      const w = doc.widthOfString(word);
      x -= w;
      doc.font(font).fontSize(size).fillColor(color);
      doc.text(word, x, y, { lineBreak: false });
      x -= SPACE;
    }
    doc.y = y + lineHeight;
  });

  doc.y += gapAfter;
}

function rule(color) {
  if (doc.y + 10 > pageBottom()) doc.addPage();
  const y = doc.y;
  doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(color).lineWidth(0.8).stroke();
  doc.moveDown(0.45);
}

for (const raw of lines) {
  const line = raw.replace(/\t/g, '  ');
  if (!line.trim()) { doc.moveDown(0.3); continue; }

  const h = line.match(/^(#{1,4})\s+(.*)$/);
  if (h) {
    const level = h[1].length;
    const size = level === 1 ? 17 : level === 2 ? 13.5 : level === 3 ? 11.2 : 10.2;
    doc.moveDown(level === 1 ? 0.2 : 0.55);
    drawRtl(h[2], { font: 'fa-bold', size, color: '#141414', gapAfter: 6 });
    if (level <= 2) rule('#d9d3c9');
    continue;
  }

  if (/^---+$/.test(line.trim())) { rule('#e4ded4'); continue; }

  if (line.startsWith('> ')) {
    drawRtl(line.slice(2), { size: 9, color: '#6b6b6b', indent: 10, gapAfter: 4 });
    continue;
  }

  const bullet = line.match(/^\s*[-*]\s+(.*)$/);
  if (bullet) {
    drawRtl(bullet[1], { size: 9.3, indent: 16, gapAfter: 2.4, bullet: '•' });
    continue;
  }

  if (/^\|/.test(line.trim())) {
    if (/^\|[\s:|-]+\|?$/.test(line.trim())) continue;
    // در جدول، خانهٔ اول (ستون اول) باید سمت راست دیده شود؛ چون drawRtl کلمه‌های
    // رشته را از راست می‌چیند، ترتیب خانه‌ها همان ترتیب ستون‌ها می‌ماند.
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean);
    drawRtl(cells.join(' · '), { size: 8.5, color: '#333', indent: 6, gapAfter: 1.8 });
    continue;
  }

  drawRtl(line, { size: 9.3, gapAfter: 3 });
}

doc.end();
await done;
const buf = Buffer.concat(chunks);
await writeFile(output, buf);
console.log('written:', output, buf.length, 'bytes');
