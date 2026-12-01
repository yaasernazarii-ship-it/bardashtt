const { PrismaClient } = require('@prisma/client');
const { createHash, randomBytes } = require('crypto');
const https = require('https');

const prisma = new PrismaClient();

function get(path, token) {
  return new Promise((resolve) => {
    const req = https.request({
      hostname: 'www.bardashtt.com',
      path,
      method: 'GET',
      headers: { Cookie: `bsid=${token}`, Accept: 'text/html' },
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', (e) => resolve({ status: 'ERR', body: e.message }));
    req.end();
  });
}

(async () => {
  const user = await prisma.user.findFirst({ where: { role: 'admin', active: true }, select: { id: true, username: true } });
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
  await prisma.session.create({ data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 3600_000), userAgent: 'debug-page' } });

  const form = await prisma.form.findUnique({ where: { slug: 'course-registration' }, select: { id: true } });

  for (const p of ['/dashboard/admin/forms', `/dashboard/admin/forms/${form.id}`]) {
    const r = await get(p, token);
    console.log('\n===', p, '->', r.status, r.headers && r.headers.location ? 'redirect:' + r.headers.location : '');
    if (r.status === 200) {
      const html = r.body;
      const marks = ['fb-tabs', 'پاسخ‌ها', 'FormBuilder', 'fb-item', 'هنوز فرمی', 'fb-head', 'error', 'Application error'];
      console.log('markers:', marks.map((m) => `${m}:${html.split(m).length - 1}`).join('  '));
      const title = html.match(/<title>([^<]*)<\/title>/);
      console.log('title:', title ? title[1] : '(none)');
    } else {
      console.log(r.body.slice(0, 200));
    }
  }

  await prisma.session.deleteMany({ where: { tokenHash } });
  await prisma.$disconnect();
})();
