const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const sandbox = fs.mkdtempSync(path.join(__dirname, '.reflections-'))
const previousCwd = process.cwd()
process.chdir(sandbox)
let admin = false
const originalLoad = Module._load
Module._load = function (name, parent, main) {
  if (name === '@/lib/admin') return { adminCookieName: () => 'test-session', isAdminToken: () => admin }
  if (name === 'next/headers') return { cookies: () => ({ get: () => undefined }) }
  if (name.startsWith('@/')) name = path.join(root, 'src', name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename)
}
const publicApi = require('../src/app/api/reflections/route.ts')
const likeApi = require('../src/app/api/reflections/[id]/like/route.ts')
const adminList = require('../src/app/api/admin/reflections/route.ts')
const adminApi = require('../src/app/api/admin/reflections/[id]/route.ts')
const { parseReflection, selectReflections } = require('../src/lib/reflection-input.ts')
const input = { book: 'کتاب نمونهٔ آزمایشی', author: 'نویسندهٔ نمونه', excerpt: 'جمله‌ای برای آزمون.', interpretation: 'برداشت آزمایشی برای بررسی ثبت و ویرایش.', fullName: 'خوانندهٔ آزمایشی' }
const request = (value, method = 'POST') => new Request('http://test.local/api/reflections', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })

after(() => {
  Module._load = originalLoad
  process.chdir(previousCwd)
  fs.rmSync(sandbox, { recursive: true, force: true })
})

test('guest publication, concurrent unlimited likes, admin edit and delete', async () => {
  const response = await publicApi.POST(request(input))
  assert.equal(response.status, 201)
  const item = await response.json()
  const context = { params: { id: item.id } }
  assert.equal((await (await publicApi.GET()).json()).length, 1)
  assert.equal((await adminList.GET()).status, 401)
  assert.equal((await adminApi.PUT(request(input, 'PUT'), context)).status, 401)
  assert.equal((await adminApi.DELETE(new Request('http://test.local', { method: 'DELETE' }), context)).status, 401)
  await Promise.all(Array.from({ length: 25 }, () => likeApi.POST(new Request('http://test.local', { method: 'POST' }), context)))
  assert.equal((await (await publicApi.GET()).json())[0].likes, 25)
  admin = true
  assert.equal((await (await adminList.GET()).json())[0].id, item.id)
  const edited = await adminApi.PUT(request({ ...input, interpretation: 'برداشت ویرایش‌شده', likes: 0, createdAt: 'invalid' }, 'PUT'), context)
  assert.equal(edited.status, 200)
  const updated = await edited.json()
  assert.equal(updated.interpretation, 'برداشت ویرایش‌شده')
  assert.equal(updated.likes, 25)
  assert.equal(updated.createdAt, item.createdAt)
  assert.equal((await (await publicApi.GET()).json())[0].interpretation, 'برداشت ویرایش‌شده')
  assert.equal((await adminApi.DELETE(new Request('http://test.local', { method: 'DELETE' }), context)).status, 200)
  assert.deepEqual(await (await publicApi.GET()).json(), [])
  assert.equal((await likeApi.POST(new Request('http://test.local', { method: 'POST' }), context)).status, 404)
  assert.equal((await adminApi.PUT(request(input, 'PUT'), context)).status, 404)
  admin = false
})

test('required fields, exact character limits, optional full name, invalid JSON', async () => {
  for (const field of ['book', 'author', 'excerpt', 'interpretation']) {
    assert.equal(parseReflection({ ...input, [field]: '   ' }), null)
  }
  assert.equal(parseReflection({ ...input, excerpt: 'ا'.repeat(401) }), null)
  assert.equal(parseReflection({ ...input, interpretation: 'ا'.repeat(601) }), null)
  assert.equal(parseReflection({ ...input, fullName: undefined }).fullName, '')
  assert.ok(parseReflection({ ...input, excerpt: 'ا'.repeat(400), interpretation: 'ا'.repeat(600) }))
  assert.equal((await publicApi.POST(request({ ...input, excerpt: 'ا'.repeat(401) }))).status, 400)
  assert.equal((await publicApi.POST(new Request('http://test.local', { method: 'POST', body: '{' }))).status, 400)
})

test('newest, popularity, Persian book search and no other field search', () => {
  const items = [{ ...input, id: 'a', book: 'کتاب زندگی', createdAt: '2026-01-01T00:00:00Z', likes: 10 }, { ...input, id: 'b', book: 'کتاب دیگر', createdAt: '2026-02-01T00:00:00Z', likes: 1 }]
  assert.equal(selectReflections(items, '', 'newest')[0].id, 'b')
  assert.equal(selectReflections(items, '', 'popular')[0].id, 'a')
  assert.equal(selectReflections(items, 'كتاب', 'newest').length, 2)
  assert.equal(selectReflections(items, 'زندگی', 'newest').length, 1)
  assert.equal(selectReflections(items, input.author, 'newest').length, 0)
})

test('five accessible fields and safe rendering of user HTML', () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { ReflectionFields } = require('../src/components/ReflectionFields.tsx')
  const { Reflections } = require('../src/components/Reflections.tsx')
  const fields = renderToStaticMarkup(React.createElement(ReflectionFields, { value: input, onChange() {} }))
  assert.equal((fields.match(/<(input|textarea)\b/g) || []).length, 5)
  assert.equal((fields.match(/required=""/g) || []).length, 4)
  const html = renderToStaticMarkup(React.createElement(Reflections, { initialItems: [{ ...input, excerpt: '<script>alert(1)</script>', id: 'test', createdAt: '2026-01-01T00:00:00Z', likes: 0 }] }))
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(html.includes('برداشتت را بنویس'))
  assert.ok(!html.includes('<form'))
  assert.ok(!html.includes('<dialog'))
  assert.ok(!html.includes('reflection-tools'))
  assert.ok(!html.includes('جستجوی نام کتاب'))
  assert.ok(!html.includes('جدیدترین'))
  assert.ok(!html.includes('محبوب‌ترین'))
  const ordered = renderToStaticMarkup(React.createElement(Reflections, { initialItems: [
    { ...input, book: 'کتاب قدیمی', id: 'old', createdAt: '2026-01-01T00:00:00Z', likes: 99 },
    { ...input, book: 'کتاب تازه', id: 'new', createdAt: '2026-02-01T00:00:00Z', likes: 0 },
  ] }))
  assert.ok(ordered.indexOf('کتاب تازه') < ordered.indexOf('کتاب قدیمی'))
  const empty = renderToStaticMarkup(React.createElement(Reflections, { initialItems: [] }))
  assert.ok(empty.includes('هنوز برداشتی ثبت نشده'))
  assert.ok(!empty.includes('با این نام کتاب'))
})

test('compact fields retain required semantics, counters and inline errors', () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { ReflectionFields } = require('../src/components/ReflectionFields.tsx')
  const html = renderToStaticMarkup(React.createElement(ReflectionFields, { value: input, onChange() {}, errors: { book: 'نام کتاب را بنویس.' } }))
  assert.ok(html.includes('rows="3"'))
  assert.ok(html.includes('rows="4"'))
  assert.ok(html.includes('maxLength="400"'))
  assert.ok(html.includes('maxLength="600"'))
  assert.ok(html.includes('aria-invalid="true"'))
  assert.ok(html.includes('نام کتاب را بنویس.'))
  assert.ok(!html.includes('(اجباری)'))
  assert.equal((html.match(/class="reflection-counter"/g) || []).length, 2)
})

test('responsive CSS contracts at 360, 390 and 1280 pixels', () => {
  const postcss = require('postcss')
  const css = postcss.parse(fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8'))
  function styles(selector, width) {
    const result = {}
    css.walkRules(rule => {
      if (!rule.selectors.includes(selector)) return
      for (let ancestor = rule.parent; ancestor; ancestor = ancestor.parent) {
        if (ancestor.type === 'atrule' && ancestor.name === 'media') {
          const limits = [...ancestor.params.matchAll(/(min|max)-width:\s*(\d+)px/g)]
          if (!limits.length) return
          if (limits.some(([, kind, size]) => kind === 'min' ? width < Number(size) : width > Number(size))) return
        }
      }
      rule.walkDecls(declaration => { result[declaration.prop] = declaration.value })
    })
    return result
  }
  for (const width of [360, 390, 1280]) {
    const fields = styles('.reflection-fields', width)
    const dialog = styles('.reflection-dialog', width)
    assert.equal(fields['grid-template-columns'], width < 720 ? 'minmax(0,1fr)' : 'repeat(2,minmax(0,1fr))')
    assert.equal(dialog['max-width'], '100%')
    assert.equal(dialog.width, width < 720 ? '100%' : 'min(600px,calc(100% - 32px))')
    assert.equal(dialog.overflow, 'hidden')
    assert.equal(styles('.reflection-form-scroll', width)['overflow-y'], 'auto')
    assert.equal(styles('.reflection-form-footer', width)['flex-shrink'], '0')
    assert.equal(styles('.reflection-form-footer .reflection-primary', width).width, '100%')
  }
})
