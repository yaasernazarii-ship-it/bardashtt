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
      headers: { Cookie: `bsid=${token}`, Accept: 'application/json' },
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
  const user = await prisma.user.findFirst({ where: { role: 'admin', active: true }, select: { id: true, username: true } });
  if (!user) { console.log('NO ADMIN'); process.exit(0); }
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
  await prisma.session.create({ data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + 3600_000), userAgent: 'debug-probe' } });

  const form = await prisma.form.findUnique({ where: { slug: 'course-registration' }, select: { id: true } });
  console.log('admin:', user.username, 'form:', form.id);

  const a = await get(`/api/admin/forms/${form.id}`, token);
  console.log('\n--- GET form', a.status, '---');
  console.log(a.body.slice(0, 500));

  const b = await get(`/api/admin/forms/${form.id}/responses`, token);
  console.log('\n--- GET responses', b.status, '---');
  console.log(b.body.slice(0, 700));

  const c = await get(`/api/admin/forms/${form.id}/responses?format=csv`, token);
  console.log('\n--- CSV', c.status, '---');
  console.log(c.body.slice(0, 300));

  await prisma.session.deleteMany({ where: { tokenHash } });
  await prisma.$disconnect();
})();
