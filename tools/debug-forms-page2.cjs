const { PrismaClient } = require('@prisma/client');
const { createHash, randomBytes } = require('crypto');
const https = require('https');

const prisma = new PrismaClient();

function get(path, token) {
  return new Promise((resolve) => {
    const req = https.request({
      hostname: 'www.bardashtt.com', path, method: 'GET',
      headers: { Cookie: `bsid=${token}` },
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', (e) => resolve({ status: 'ERR', body: e.message }));
    req.end();
  });
}

(async () => {
  const user = await prisma.user.findFirst({ where: { role: 'admin', active: true }, select: { id: true } });
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
  await prisma.session.create({ data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 3600_000), userAgent: 'dbg' } });
  const form = await prisma.form.findUnique({ where: { slug: 'course-registration' }, select: { id: true } });

  const r = await get(`/dashboard/admin/forms/${form.id}`, token);
  const html = r.body;

  // قطعه‌های حاوی error
  const idx = [];
  let i = html.indexOf('error');
  while (i !== -1 && idx.length < 12) { idx.push(i); i = html.indexOf('error', i + 1); }
  console.log('error occurrences:', idx.length);
  for (const p of idx.slice(0, 6)) {
    console.log('  ...', html.slice(Math.max(0, p - 90), p + 60).replace(/\s+/g, ' '));
  }

  // آیا کلاس‌های CSS فرم‌ساز سرو می‌شوند؟
  const cssLinks = [...html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1]);
  console.log('\ncss chunks:', cssLinks.length);

  // آیا اسکریپت فرم‌ساز در صفحه هست؟
  console.log('fb strings in html:', ['fb-tabs', 'fb-build', 'fb-card', 'FormBuilder', 'در حال دریافت فرم'].map((m) => `${m}:${html.split(m).length - 1}`).join('  '));

  await prisma.session.deleteMany({ where: { tokenHash } });
  await prisma.$disconnect();
})();
