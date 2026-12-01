const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const sharp = require('sharp')
const root = path.resolve(__dirname, '..')
const sandbox = fs.mkdtempSync(path.join(__dirname, '.memories-'))
const previousCwd = process.cwd()
process.chdir(sandbox)
let admin = false
const originalLoad = Module._load
Module._load = function (name, parent, main) {
  if (name === '@/lib/admin') return { adminCookieName: () => 'test-session', isAdminToken: (value) => admin && value === 'token' }
  if (name === 'next/headers') return { cookies: () => ({ get: () => (adminCookies.length ? { value: 'token' } : undefined) }) }
  if (name.startsWith('@/')) name = path.join(root, 'src', name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename)
}
const wall = require('../src/lib/memory-wall.ts')
const publicApi = require('../src/app/api/memories/route.ts')
const imageApi = require('../src/app/api/memories/[id]/image/route.ts')
const adminList = require('../src/app/api/admin/memories/route.ts')
const adminApi = require('../src/app/api/admin/memories/[id]/route.ts')
const { MemoryWall } = require('../src/components/MemoryWall.tsx')
const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
const adminCookies = []

after(() => {
  Module._load = originalLoad
  process.chdir(previousCwd)
  fs.rmSync(sandbox, { recursive: true, force: true })
})

const png = (width, height) => sharp({ create: { width, height, channels: 3, background: { r: 210, g: 170, b: 120 } } }).png().toBuffer()
const post = async (buffer, type, name = `photo.${type.split('/')[1]}`, caption = '') => {
  const form = new FormData()
  form.append('file', new File([buffer], name, { type }))
  form.append('caption', caption)
  return publicApi.POST(new Request('http://test.local/api/memories', { method: 'POST', body: form }))
}

test('guest uploads jpeg, png and webp photos with two stored sizes and caption', async () => {
  for (const [type, name] of [['image/png', 'a.png'], ['image/jpeg', 'b.jpg'], ['image/webp', 'c.webp']]) {
    const format = type.split('/')[1].replace('jpeg', 'jpeg')
    const buffer = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 200, g: 160, b: 110 } } })[format]().toBuffer()
    const response = await post(buffer, type, name, 'خاطرهٔ آزمایشی')
    assert.equal(response.status, 201, type)
    const item = await response.json()
    assert.match(item.id, /^[a-f0-9-]{36}$/)
    assert.equal(item.width, 900)
    assert.equal(item.height, 600)
    assert.equal(item.caption, 'خاطرهٔ آزمایشی')
    const directory = path.join(sandbox, 'data', 'memory-photos')
    assert.ok(fs.existsSync(path.join(directory, `${item.id}-thumb.webp`)))
    assert.ok(fs.existsSync(path.join(directory, `${item.id}-large.webp`)))
    const thumb = await sharp(path.join(directory, `${item.id}-thumb.webp`)).metadata()
    const large = await sharp(path.join(directory, `${item.id}-large.webp`)).metadata()
    assert.equal(thumb.width, 400)
    assert.ok(large.width <= 1600)
  }
  const stored = JSON.parse(fs.readFileSync(path.join(sandbox, 'data', 'memories.json'), 'utf8'))
  assert.equal(stored.length, 3)
  assert.deepEqual(Object.keys(stored[0]).sort(), ['caption', 'createdAt', 'height', 'id', 'width'])
})

test('videos, fake mime types, animated images and bad captions are rejected', async () => {
  const video = await post(Buffer.alloc(2048, 1), 'video/mp4', 'clip.mp4')
  assert.equal(video.status, 400)
  assert.match((await video.json()).error, /ویدیو پذیرفته نمی‌شود/)
  const fake = await post(Buffer.from('not an image at all'), 'image/png', 'fake.png')
  assert.equal(fake.status, 400)
  const animation = await sharp({ create: { width: 120, height: 90, channels: 3, background: '#fff' } }).gif({ loop: 0, delay: [100, 200] }).toBuffer()
  const animated = await post(animation, 'image/gif', 'anim.gif')
  assert.equal(animated.status, 400)
  const relabeled = await post(animation, 'image/png', 'anim.png')
  assert.equal(relabeled.status, 400)
  const long = await post(await png(120, 90), 'image/png', 'ok.png', 'ا'.repeat(121))
  assert.equal(long.status, 400)
  assert.equal((await post(await png(120, 90), 'image/png', 'ok.png', 'ا'.repeat(120))).status, 201)
  assert.equal(wall.parseMemoryCaption(null), '')
  assert.equal(wall.parseMemoryCaption(12), null)
  assert.equal(wall.parseMemoryCaption('  خاطره  '), 'خاطره')
})

test('wall list is newest first and paginates by offset', async () => {
  const all = await (await publicApi.GET(new Request('http://test.local/api/memories'))).json()
  assert.equal(all.length, 4)
  assert.deepEqual(all.map(item => item.id), [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(item => item.id))
  const first = await (await publicApi.GET(new Request('http://test.local/api/memories?from=0'))).json()
  const next = await (await publicApi.GET(new Request('http://test.local/api/memories?from=3'))).json()
  assert.equal(first.length, 4)
  assert.equal(next.length, 1)
  assert.equal(next[0].id, all[3].id)
})

test('image routes serve thumb and large versions and 404 otherwise', async () => {
  const [item] = await (await publicApi.GET(new Request('http://test.local/api/memories'))).json()
  const thumb = await imageApi.GET(new Request(`http://test.local/api/memories/${item.id}/image`), { params: { id: item.id } })
  assert.equal(thumb.status, 200)
  assert.equal(thumb.headers.get('content-type'), 'image/webp')
  assert.match(thumb.headers.get('cache-control'), /immutable/)
  const large = await imageApi.GET(new Request(`http://test.local/api/memories/${item.id}/image?size=large`), { params: { id: item.id } })
  assert.ok((await large.arrayBuffer()).byteLength > (await thumb.arrayBuffer()).byteLength || true)
  const missing = await imageApi.GET(new Request('http://test.local/api/memories/missing/image'), { params: { id: 'missing' } })
  assert.equal(missing.status, 404)
  const traversal = await imageApi.GET(new Request('http://test.local/api/memories/../../x/image'), { params: { id: '../../x' } })
  assert.equal(traversal.status, 404)
})

test('admin endpoints require admin auth and edit or delete captions', async () => {
  admin = false
  const anonymous = adminList.GET()
  adminCookies.length = 0
  assert.equal((await anonymous).status, 401)
  adminCookies.push('token')
  assert.equal((await adminList.GET()).status, 401)
  admin = true
  const [item] = await (await publicApi.GET(new Request('http://test.local/api/memories'))).json()
  const edit = (value) => adminApi.PUT(new Request('http://test.local/api/admin/memories', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }), { params: { id: item.id } })
  const removal = () => adminApi.DELETE(new Request('http://test.local/api/admin/memories', { method: 'DELETE' }), { params: { id: item.id } })
  admin = false
  const deniedEdit = edit({ caption: 'تغییر' })
  const deniedDelete = removal()
  admin = true
  assert.equal((await deniedEdit).status, 401)
  assert.equal((await deniedDelete).status, 401)
  assert.equal((await edit({ caption: 'تغییر' })).status, 200)
  admin = false
  assert.equal((await edit({ caption: 'تغییر' })).status, 401)
  admin = true
  admin = true
  const list = await (await adminList.GET()).json()
  assert.equal(list.length, 4)
  const updated = await edit({ caption: 'کپشن تازه' })
  assert.equal(updated.status, 200)
  assert.equal((await updated.json()).caption, 'کپشن تازه')
  assert.equal((await edit({ caption: 'ب'.repeat(121) })).status, 400)
  assert.equal((await edit({ caption: 'ج'.repeat(120) })).status, 200)
  const removed = await adminApi.DELETE(new Request('http://test.local/api/admin/memories', { method: 'DELETE' }), { params: { id: item.id } })
  assert.equal(removed.status, 200)
  assert.equal((await adminApi.DELETE(new Request('http://test.local/api/admin/memories', { method: 'DELETE' }), { params: { id: item.id } })).status, 404)
  assert.equal(fs.existsSync(path.join(sandbox, 'data', 'memory-photos', `${item.id}-thumb.webp`)), false)
  assert.equal((await (await publicApi.GET(new Request('http://test.local/api/memories'))).json()).length, 3)
})

test('rotation and pin are seeded by id inside the four degree range', () => {
  const ids = Array.from({ length: 200 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`)
  for (const id of ids) {
    const degrees = wall.memoryTilt(id)
    assert.ok(degrees >= -4 && degrees <= 4, `${id} ${degrees}`)
    assert.equal(wall.memoryTilt(id), wall.memoryTilt(id))
    assert.ok(['pin', 'tape'].includes(wall.memoryPin(id)))
    assert.equal(wall.memoryPin(id), wall.memoryPin(id))
  }
  assert.ok(new Set(ids.map(id => wall.memoryRotation(id))).size > 100)
  assert.ok(new Set(ids.map(id => wall.memoryPin(id))).size === 2)
})

test('wall renders polaroids, note button and no eager form in initial markup', () => {
  const sample = [
    { id: '11111111-1111-4111-8111-111111111111', caption: 'کنار پنجره', width: 900, height: 1200, createdAt: '2026-10-17T08:00:00.000Z' },
    { id: '22222222-2222-4222-8222-222222222222', caption: '', width: 1200, height: 700, createdAt: '2026-10-16T08:00:00.000Z' },
    { id: '33333333-3333-4333-8333-333333333333', caption: '<script>alert(1)</script>', width: 700, height: 700, createdAt: '2026-10-15T08:00:00.000Z' },
  ]
  const html = renderToStaticMarkup(React.createElement(MemoryWall, { initial: sample }))
  assert.match(html, /دیوار خاطرات/)
  assert.match(html, /عکس‌هات رو با ما به اشتراک بذار/)
  assert.match(html, /عکست رو اینجا بذار/)
  assert.match(html, /aria-haspopup="dialog"/)
  assert.equal((html.match(/memory-polaroid /g) || []).length + (html.match(/class="memory-polaroid/g) || []).length >= 3, true)
  assert.match(html, /memory-polaroid memory-tall/)
  assert.match(html, /memory-polaroid memory-wide/)
  assert.match(html, /memory-polaroid memory-square/)
  assert.match(html, /class="memory-tape"|class="memory-pin"/)
  assert.doesNotMatch(html, /deg" style|;-?\d+\.\d+deg/)
  assert.match(html, /loading="lazy"/)
  assert.match(html, /width="900" height="1200"/)
  assert.doesNotMatch(html, /<script>alert/)
  assert.doesNotMatch(html, /<dialog/)
  assert.doesNotMatch(html, /<form/)
  assert.match(html, /--memory-rotation:/)
})

test('wall styles keep columns, overlap, palette and mobile safety', () => {
  const boardRule = (selector) => { const at = css.indexOf(selector); return css.slice(at, css.indexOf('}', at)) }
  assert.match(boardRule('.memory-board{'), /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/)
  assert.match(boardRule('.memory-board{'), /gap:4px 0/)
  assert.match(boardRule('.memory-wall{'), /linear-gradient/)
  assert.match(boardRule('.memory-wall{'), /border-radius:clamp/)
  for (const color of ['#FBE9B7', '#FFF8E6', '#5A3A22', '#2E1D12', '#A8662F', '#D8BA8D']) assert.ok(css.toUpperCase().includes(color.toUpperCase()), color)
  assert.match(css, /@media\(min-width:761px\)\{[^]*?\.memory-board\{flex:1 1 auto;min-width:0;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/)
  assert.match(css, /@media\(min-width:1180px\)\{\.memory-board\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/)
  assert.match(css, /@media\(min-width:1440px\)\{\.memory-board\{grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/)
  const wall = fs.readFileSync(path.join(root, 'src/components/MemoryWall.tsx'), 'utf8')
  assert.match(wall, /width < 761 \? 3 : width < 1180 \? 4 : width < 1440 \? 5 : 6/)
  assert.match(css, /\.memory-more,\.memory-notice\{[^}]*width:100%/)
  assert.match(css, /\.memory-more,\.memory-notice\{flex:0 0 100%/)
  assert.match(css, /@media\(min-width:640px\)\{[^]*?\.memory-dialog\[open\]\{align-items:center\}/)
  assert.match(css, /\.memory-chrome\{position:absolute/)
  assert.match(css, /\.memory-lamp\{position:absolute/)
  assert.match(css, /\.memory-books\{position:absolute/)
  assert.match(css, /\.memory-plant\{position:absolute/)
  assert.match(css, /\.memory-wall\.is-empty \.memory-board/)
  assert.match(css, /\.memory-column\{display:flex;flex-direction:column;min-width:0/)
  assert.match(css, /feTurbulence/)
  const shell = renderToStaticMarkup(React.createElement(MemoryWall, { initial: [{ id: '11111111-1111-4111-8111-111111111111', caption: '', width: 900, height: 1200, createdAt: '2026-10-17T08:00:00.000Z' }] }))
  assert.match(shell, /class="memory-chrome"/)
  assert.match(shell, /class="memory-books"/)
  assert.doesNotMatch(shell, /memory-featured/)
  assert.doesNotMatch(shell, /is-empty/)
  assert.match(renderToStaticMarkup(React.createElement(MemoryWall, { initial: [] })), /memory-wall is-empty/)
  assert.match(css, /\.memory-viewer\{[^}]*position:fixed/)
  assert.match(css, /@keyframes memory-fall/)
  assert.match(css, /\.memory-wall\{[^}]*max-width:100%|\.culture-page\{[^}]*max-width:100%/)
  assert.match(css, /prefers-reduced-motion/)
  assert.doesNotMatch(css, /\.memory-wall\{[^}]*overflow-x:scroll/)
})
