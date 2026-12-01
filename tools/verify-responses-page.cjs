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
  const r = await get(`/dashboard/admin/forms/${form.id}/responses`, token);
  console.log('responses page:', r.status);
  const html = r.body;
  const markers = ['پاسخ‌های', 'fb-table', 'یاسر نظری', '09109196747', 'خروجی اکسل', 'هنوز پاسخی', 'مقدماتی'];
  console.log(markers.map((m) => `${m}:${html.split(m).length - 1}`).join('  '));

  const list = await get('/dashboard/admin/forms', token);
  console.log('\nlist page:', list.status, 'پاسخ‌ها links:', list.body.split('/responses').length - 1);

  await prisma.session.deleteMany({ where: { tokenHash } });
  await prisma.$disconnect();
})();
