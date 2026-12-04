const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const previousCwd = process.cwd()
const sandbox = fs.mkdtempSync(path.join(__dirname, '.discounts-'))
process.chdir(sandbox)
let admin = true
const load = Module._load
Module._load = function(name, parent, main) {
  if (name === '@/lib/admin') return { adminCookieName: () => 'test', isAdminToken: () => admin }
  if (name === 'next/headers') return { cookies: () => ({ get: () => undefined }) }
  if (name.startsWith('@/')) name = path.join(root, 'src', name.slice(2))
  return load.call(this, name, parent, main)
}
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename)
const dates = require('../src/lib/discounts.ts')
const store = require('../src/lib/store.ts')
const api = require('../src/app/api/admin/discounts/route.ts')
const publicApi = require('../src/app/api/products/route.ts')
const valid = { title: 'تخفیف کافه', startDate: '۱۴۰۵/۸/۱', endDate: '۱۴۰۵/۸/۳', percent: '۲۰' }
const post = input => api.POST(new Request('http://test/api/admin/discounts', { method: 'POST', body: JSON.stringify(input) }))
after(() => { Module._load = load; process.chdir(previousCwd); fs.rmSync(sandbox, { recursive: true, force: true }) })

test('Jalali normalization validates leap days, digits and month lengths', () => {
  for (const [input, expected] of [['۱۴۰۵/۸/۱', '1405/08/01'], ['١٤٠٥-٨-١', '1405/08/01'], ['1403/12/30', '1403/12/30'], ['1404/12/30', null], ['1405/07/31', null], ['1405/13/01', null], ['1405/00/01', null], ['1405/01/00', null]]) assert.equal(dates.normalizeJalaliDate(input), expected, input)
  assert.equal(dates.tehranJalaliDate(new Date('2026-10-25T12:00:00Z')), '1405/08/03')
  for (const change of [{ percent: 0 }, { percent: 101 }, { percent: true }, { percent: 10.5 }, { title: '' }, { startDate: '1405/08/04' }, { endDate: '1404/12/30' }]) assert.equal(dates.parseDiscount({ ...valid, ...change }), null)
})

test('discount percentages accept a trailing percent sign and reject malformed values', () => {
  for (const percent of ['20%', '۲۰٪', '٢٠٪', ' ۲۰ ٪ ', '20', 20]) {
    assert.deepEqual(dates.parseDiscount({ title: 'روز مادر', startDate: '1405/8/15', endDate: '1405/8/16', percent }), { title: 'روز مادر', startDate: '1405/08/15', endDate: '1405/08/16', percent: 20 })
  }
  for (const percent of ['%', '٪', '20%%', '2%0', '101%', '0٪', '20.5%', 'بیست']) assert.equal(dates.parseDiscount({ ...valid, percent }), null)
})

test('schedule boundaries follow Tehran midnight, include final day and never stack', () => {
  const discounts = [{ id: 'a', title: 'یک روز', startDate: '1405/08/03', endDate: '1405/08/03', percent: 10 }, { id: 'b', title: 'بیشتر', startDate: '1405/08/03', endDate: '1405/08/03', percent: 20 }]
  assert.equal(dates.activeDiscount(discounts, new Date('2026-10-24T20:29:59Z')), null)
  assert.equal(dates.activeDiscount(discounts, new Date('2026-10-24T20:30:00Z')).percent, 20)
  assert.equal(dates.activeDiscount(discounts, new Date('2026-10-25T20:29:59Z')).percent, 20)
  assert.equal(dates.activeDiscount(discounts, new Date('2026-10-25T20:30:00Z')), null)
})

test('admin writes require auth and valid input; concurrent schedules preserve products', async () => {
  const products = await store.getProducts()
  admin = false
  assert.equal((await api.GET()).status, 401)
  assert.equal((await post(valid)).status, 401)
  assert.equal((await api.DELETE(new Request('http://test?id=x'))).status, 401)
  admin = true
  assert.equal((await post({ ...valid, percent: 0 })).status, 400)
  assert.equal((await api.POST(new Request('http://test', { method: 'POST', body: '{' }))).status, 400)
  const today = dates.tehranJalaliDate()
  const responses = await Promise.all([post({ ...valid, startDate: today, endDate: today, percent: '20%' }), post({ ...valid, startDate: today, endDate: today, percent: '۳۰٪' })])
  responses.forEach(response => assert.equal(response.status, 201))
  assert.equal((await store.getDiscountSchedules()).length, 2)
  assert.deepEqual(await store.getProducts(), products)
  const publicResponse = await publicApi.GET()
  assert.match(publicResponse.headers.get('Cache-Control'), /no-store/)
  const catalog = await publicResponse.json()
  catalog.forEach((product, index) => { assert.equal(product.discountPercent, 30); assert.equal(product.price, products[index].price) })
  for (const discount of await store.getDiscountSchedules()) assert.equal((await api.DELETE(new Request('http://test?id=' + discount.id))).status, 200)
  assert.equal((await (await publicApi.GET()).json())[0].discountPercent, undefined)
})

test('menu renders percentage and reduced price while keeping original price unchanged', () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { DigitalMenu } = require('../src/components/DigitalMenu.tsx')
  const original = React.useState
  let state = 0
  React.useState = value => { state++; return [state === 3 ? [{ id: 'p', name: 'قهوه تست', category: 'قهوه', price: 100000, available: true, stock: 1, discountPercent: 20 }] : value, () => {}] }
  try {
    const html = renderToStaticMarkup(React.createElement(DigitalMenu))
    assert.match(html, /۲۰٪ تخفیف/)
    assert.match(html, /<del>۱۰۰٬۰۰۰ تومان<\/del>/)
    assert.match(html, /۸۰٬۰۰۰ تومان/)
  } finally { React.useState = original }
})
