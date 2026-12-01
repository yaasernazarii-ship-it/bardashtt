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
  const list = await prisma.form.findMany({ select: { id: true, title: true, _count: { select: { responses: true } } } });

  const r1 = await get('/dashboard/admin/forms', token);
  console.log('LIST', r1.status, '| titles:', list.map((f) => `${f.title}(${f._count.responses})`).join(', '));
  for (const f of list) {
    console.log('   title in html:', f.title, '->', r1.body.split(f.title).length - 1, '| responses link:', r1.body.split(`/forms/${f.id}/responses`).length - 1);
  }

  const r2 = await get(`/dashboard/admin/forms/${form.id}`, token);
  console.log('\nEDITOR', r2.status, '| tabs:', r2.body.split('fb-tabs').length - 1, '| field cards:', r2.body.split('fb-fieldcard').length - 1, '| responses link:', r2.body.split('/responses').length - 1);

  const r3 = await get(`/dashboard/admin/forms/${form.id}/responses`, token);
  console.log('RESPONSES', r3.status, '| row:', r3.body.split('is-unread').length - 1, '| name:', r3.body.split('یاسر نظری').length - 1);

  await prisma.session.deleteMany({ where: { tokenHash } });
  await prisma.$disconnect();
})();
