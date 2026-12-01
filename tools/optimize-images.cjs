// بهینه‌سازی تصاویر سنگین هر دو اپ روی سرور. خروجی در پوشهٔ هدف نوشته می‌شود تا
// قبل از جایگزینی، اندازه‌ها بررسی شوند.
const sharp = require(process.env.SHARP_PATH || 'sharp');
const fs = require('fs');
const path = require('path');

const jobs = [
  // ── اپ اصلی ─────────────────────────────────────────────
  { src: '/var/www/bardasht-nextjs/public/imgg.png', out: '/tmp/imgopt/main/imgg.png', resize: { height: 240 }, png: { compressionLevel: 9, palette: true, quality: 90 } },
  { src: '/var/www/bardasht-nextjs/public/home-acting-workshop.jpg', out: '/tmp/imgopt/main/home-acting-workshop.jpg', resize: { width: 1400 }, jpeg: { quality: 80, mozjpeg: true } },
  { src: '/var/www/bardasht-nextjs/public/bardasht-logo.png', out: '/tmp/imgopt/main/bardasht-logo.png', resize: { width: 512, height: 512, fit: 'inside' }, png: { compressionLevel: 9, palette: true, quality: 90 } },
  { src: '/var/www/bardasht-nextjs/public/edu-avicenna.jpg', out: '/tmp/imgopt/main/edu-avicenna.jpg', resize: { width: 1000 }, jpeg: { quality: 80, mozjpeg: true } },
  { src: '/var/www/bardasht-nextjs/public/story-venue.jpg', out: '/tmp/imgopt/main/story-venue.jpg', resize: { width: 1200 }, jpeg: { quality: 78, mozjpeg: true } },
  { src: '/var/www/bardasht-nextjs/public/hero-cinema-bg.png', out: '/tmp/imgopt/main/hero-cinema-bg.webp', resize: { width: 1600 }, webp: { quality: 82, effort: 6 } },
  { src: '/var/www/bardasht-nextjs/public/hero-cinema-bg.png', out: '/tmp/imgopt/main/hero-cinema-bg.jpg', resize: { width: 1600 }, jpeg: { quality: 82, mozjpeg: true } },

  // ── اپ کافه ─────────────────────────────────────────────
  { src: '/var/www/bardasht-cafe/public/images/bardasht-logo.jpeg', out: '/tmp/imgopt/cafe/bardasht-logo.jpeg', resize: { width: 360, height: 360, fit: 'inside' }, jpeg: { quality: 85, mozjpeg: true } },
  { src: '/var/www/bardasht-cafe/public/images/acting-offer.jpeg', out: '/tmp/imgopt/cafe/acting-offer.jpeg', resize: { width: 1056 }, jpeg: { quality: 80, mozjpeg: true } },
  { src: '/var/www/bardasht-cafe/public/images/bardasht-space.webp', out: '/tmp/imgopt/cafe/bardasht-space.webp', resize: { width: 1400 }, webp: { quality: 80, effort: 6 } },
];

(async () => {
  for (const job of jobs) {
    try {
      fs.mkdirSync(path.dirname(job.out), { recursive: true });
      let img = sharp(job.src).rotate();
      if (job.resize) img = img.resize(job.resize);
      if (job.png) img = img.png(job.png);
      else if (job.jpeg) img = img.jpeg(job.jpeg);
      else if (job.webp) img = img.webp(job.webp);
      const info = await img.toFile(job.out);
      const before = fs.statSync(job.src).size;
      console.log(
        `${(before / 1024).toFixed(0)}K -> ${(info.size / 1024).toFixed(0)}K  ${path.basename(job.out)}  ${info.width}x${info.height}`,
      );
    } catch (e) {
      console.log(`FAIL ${job.src}: ${e.message}`);
    }
  }
})();
