const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const sandbox = fs.mkdtempSync(path.join(__dirname, '.products-'))
const previousCwd = process.cwd()
process.chdir(sandbox)
let admin = true
const originalLoad = Module._load
Module._load = function(name, parent, main) {
  if (name === '@/lib/admin') return { adminCookieName: () => 'test-session', isAdminToken: () => admin }
  if (name === 'next/headers') return { cookies: () => ({ get: () => undefined }) }
  if (name.startsWith('@/')) name = path.join(root, 'src', name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename)
const { parseProductRows, productNumber } = require('../src/lib/product-import.ts')
const adminApi = require('../src/app/api/admin/products/route.ts')
const publicApi = require('../src/app/api/products/route.ts')
const put = products => adminApi.PUT(new Request('http://test.local/api/admin/products', { method: 'PUT', body: JSON.stringify(products) }))
after(() => { Module._load = originalLoad; process.chdir(previousCwd); fs.rmSync(sandbox, { recursive: true, force: true }) })

test('product management search matches name, category and description', () => {
  const source = fs.readFileSync(path.join(root, 'src/app/admin/products/page.tsx'), 'utf8')
  assert.match(source, /normalizeSearch\(query\)/)
  assert.match(source, /product\.name, product\.category, product\.description/)
  assert.match(source, /placeholder="نام، دسته‌بندی یا توضیحات…"/)
})

test('product image uploads persist automatically after selection', () => {
  const source = fs.readFileSync(path.join(root, 'src/app/admin/products/page.tsx'), 'utf8')
  assert.match(source, /await persist\(next, field === 'image' \? 'عکس محصول ذخیره شد\.' : 'فیلم محصول ذخیره شد\.'\)/)
})

test('bulk paste supports Persian and Arabic digits, grouping and optional defaults', () => {
  assert.equal(productNumber('۱۲۸٬۰۰۰'), 128000)
  assert.equal(productNumber('١٢٨,٠٠٠'), 128000)
  const parsed = parseProductRows('اسپرسو\t۸۵٬۰۰۰\nکتاب\t۳۰۰۰۰۰\tکتاب\t۰\tتوضیح', 'قهوه', 20)
  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.products.length, 2)
  assert.equal(parsed.products[0].stock, 20)
  assert.equal(parsed.products[0].category, 'قهوه')
  assert.equal(parsed.products[1].available, false)
  assert.equal(parsed.products[1].description, 'توضیح')
  assert.equal(parseProductRows('نام محصول\tقیمت\nاسپرسو\t85000', 'قهوه', 20).products.length, 1)
})

test('bulk paste reports row errors and rejects oversized batches', () => {
  for (const input of ['', 'اسپرسو', 'اسپرسو\t۰', 'اسپرسو\t12.5', 'اسپرسو\t100\tهمه', 'اسپرسو\t100\tقهوه\t-1', 'اسپرسو\t100\tقهوه\t1.5']) assert.ok(parseProductRows(input, 'قهوه', 20).errors.length, input)
  const mixed = parseProductRows('درست\t100\nغلط\tنه', 'قهوه', 20)
  assert.equal(mixed.products.length, 1)
  assert.match(mixed.errors[0], /ردیف 2/)
  assert.ok(parseProductRows(Array(501).fill('محصول\t100').join('\n'), 'قهوه', 20).errors.length)
})

test('saved products survive reload and immediately appear in the public menu API', async () => {
  const parsed = parseProductRows('اسپرسو جدید\t۸۵۰۰۰\nکیک جدید\t۱۲۰۰۰۰\tکیک و دسر\t۰', 'قهوه', 20)
  const products = parsed.products.map((product, index) => ({ ...product, id: `test-${index}` }))
  const saved = await put(products)
  assert.equal(saved.status, 200)
  const reloaded = await adminApi.GET()
  assert.deepEqual((await reloaded.json()).map(p => p.name), ['اسپرسو جدید', 'کیک جدید'])
  const publicResponse = await publicApi.GET()
  assert.match(publicResponse.headers.get('cache-control'), /no-store/)
  const catalog = await publicResponse.json()
  assert.equal(catalog[0].available, true)
  assert.equal(catalog[1].available, false)
  assert.equal(catalog.length, 2)
  const disk = JSON.parse(fs.readFileSync(path.join(sandbox, 'data/store.json'), 'utf8'))
  assert.equal(disk.products[0].name, 'اسپرسو جدید')
})

test('invalid writes do not replace existing products and authentication remains enforced', async () => {
  const valid = { id: 'valid', name: 'محصول معتبر', category: 'قهوه', price: 1000, stock: 20, available: true }
  assert.equal((await put([valid])).status, 200)
  for (const change of [{ price: 0 }, { price: null }, { price: 2.5 }, { stock: -1 }, { stock: 1.5 }, { name: '' }, { category: 'همه' }]) assert.equal((await put([{ ...valid, ...change }])).status, 400)
  assert.equal((await put([valid, valid])).status, 400)
  assert.equal((await adminApi.PUT(new Request('http://test.local', { method: 'PUT', body: '{' }))).status, 400)
  assert.equal((await (await adminApi.GET()).json())[0].id, 'valid')
  admin = false
  assert.equal((await adminApi.GET()).status, 401)
  assert.equal((await put([valid])).status, 401)
  admin = true
})

test('quick registration sends new and existing products, resets only on success and preserves failed drafts', async () => {
  const React = require('react')
  const ProductsPage = require('../src/app/admin/products/page.tsx').default
  const hooks = { useState: React.useState, useRef: React.useRef, useEffect: React.useEffect }
  const previousFetch = global.fetch
  const existing = { id: 'existing', name: 'موجود', category: 'قهوه', price: 100, stock: 2, available: true }
  const draft = { id: '', name: 'جدید', category: 'قهوه', price: 200, stock: 20, available: true, description: '', mark: '' }
  function mount() {
    const values = [[existing], draft, false, true, false, false, '', '', '', 'همه', 0, '', 'قهوه', 20, null]
    const writes = []; let stateIndex = 0; let refIndex = 0
    React.useState = () => { const index = stateIndex++; return [values[index], value => writes.push([index, value])] }
    React.useRef = () => ++refIndex === 1 ? { current: { focus() {} } } : { current: false }
    React.useEffect = () => {}
    const tree = ProductsPage()
    function locate(node) {
      if (!node || typeof node !== 'object') return null
      if (node.type === 'form') return node
      for (const child of React.Children.toArray(node.props?.children)) { const result = locate(child); if (result) return result }
      return null
    }
    return { form: locate(tree), writes }
  }
  try {
    const success = mount()
    global.fetch = async (url, options) => {
      assert.equal(url, '/api/admin/products')
      const body = JSON.parse(options.body)
      assert.equal(body[0].name, 'جدید')
      assert.equal(body[1].id, 'existing')
      return { ok: true, json: async () => body }
    }
    await success.form.props.onSubmit({ preventDefault() {} })
    assert.ok(success.writes.some(([index, value]) => index === 0 && value.length === 2))
    assert.ok(success.writes.some(([index, value]) => index === 1 && value.name === ''))
    const failure = mount()
    global.fetch = async () => ({ ok: false, json: async () => ({ error: 'ذخیره نشد' }) })
    await failure.form.props.onSubmit({ preventDefault() {} })
    assert.equal(failure.writes.some(([index]) => index === 0 || index === 1), false)
    assert.ok(failure.writes.some(([index, value]) => index === 6 && value === 'ذخیره نشد'))
  } finally { Object.assign(React, hooks); global.fetch = previousFetch }
})

test('custom categories persist with products, support bulk paste and reject invalid names', async () => {
  const { getProductCategories, validProductCategory } = require('../src/lib/data.ts')
  const parsed = parseProductRows('املت\t۹۵۰۰۰\tصبحانه\nاسموتی موز\t۱۲۰۰۰۰\tاسموتی', 'قهوه', 20)
  assert.deepEqual(parsed.errors, [])
  const products = parsed.products.map((product, index) => ({ ...product, id: `custom-${index}` }))
  products[0].category = '  صبحانه  '
  assert.equal((await put(products)).status, 200)
  const reloaded = await (await adminApi.GET()).json()
  assert.equal(reloaded[0].category, 'صبحانه')
  const catalog = await (await publicApi.GET()).json()
  const categories = getProductCategories([...catalog, { category: 'صبحانه' }])
  assert.equal(categories.filter(name => name === 'صبحانه').length, 1)
  assert.ok(categories.includes('اسموتی'))
  assert.ok(categories.includes('قهوه'))
  for (const category of ['', '  ', 'همه', ' همه ', 'x'.repeat(81), 'نام\u0000دسته', null, 12]) {
    assert.equal(validProductCategory(category), false)
    assert.equal((await put([{ ...products[0], category }])).status, 400)
  }
  assert.equal(validProductCategory('شیرینی و دسر'), true)
  assert.equal(parseProductRows('تست\t100', 'صبحانه', 20).products[0].category, 'صبحانه')
})

test('custom categories are visible and filterable in the public menu', () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { DigitalMenu } = require('../src/components/DigitalMenu.tsx')
  const previous = React.useState
  const products = [{ id: 'custom', name: 'املت', category: 'صبحانه', price: 95000, stock: 20, available: true, description: '', mark: '' }]
  try {
    React.useState = initial => previous(Array.isArray(initial) && initial.some(item => item.id === 'latte') ? products : initial === 'همه' ? 'صبحانه' : initial)
    const html = renderToStaticMarkup(React.createElement(DigitalMenu))
    assert.match(html, /class="category-tile is-active" aria-pressed="true"[^>]*>.*?<span class="category-tile-label">صبحانه<\/span>/)
    assert.match(html, /<span class="category-tile-label">همه محصولات<\/span>/)
    assert.match(html, /املت/)
    assert.doesNotMatch(html, /لاته برداشت/)
  } finally { React.useState = previous }
})

test('category selector adds trimmed names without submitting a product and handles cancel and invalid input', () => {
  const React = require('react')
  const { ProductCategorySelect } = require('../src/components/ProductCategorySelect.tsx')
  const previous = React.useState
  function mount(values) {
    let index = 0
    const writes = [], selected = []
    React.useState = () => { const position = index++; return [values[position], value => writes.push([position, value])] }
    return { tree: ProductCategorySelect({ value: 'قهوه', options: ['قهوه'], onChange: name => selected.push(name) }), writes, selected }
  }
  try {
    const initial = mount([false, '', ''])
    initial.tree.props.children[0].props.children[1].props.onChange({ target: { value: '' } })
    assert.deepEqual(initial.writes[0], [0, true])
    const ready = mount([true, '  صبحانه  ', ''])
    const panel = ready.tree.props.children[1]
    assert.equal(panel.props.children[1].props.type, 'button')
    panel.props.children[1].props.onClick()
    assert.deepEqual(ready.selected, ['صبحانه'])
    const invalid = mount([true, 'همه', ''])
    invalid.tree.props.children[1].props.children[1].props.onClick()
    assert.deepEqual(invalid.selected, [])
    assert.ok(invalid.writes.some(([index]) => index === 2))
    const cancel = mount([true, 'test', ''])
    cancel.tree.props.children[1].props.children[2].props.onClick()
    assert.ok(cancel.writes.some(([index, value]) => index === 0 && value === false))
  } finally { React.useState = previous }
})

test('product UI persists additions before resetting form, has retry protection and bulk review', () => {
  const source = fs.readFileSync(path.join(root, 'src/app/admin/products/page.tsx'), 'utf8')
  assert.match(source, /if \(await persist\(\[next, \.\.\.products\]/)
  assert.match(source, /if \(await persist\(\[\.\.\.next, \.\.\.products\]/)
  assert.match(source, /loaded &&/)
  assert.doesNotMatch(source, /initialProducts/)
  assert.match(source, /preview.errors.length/)
  assert.match(source, /beforeunload/)
  assert.match(source, /const PAGE_SIZE = 24/)
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /\.product-quick-create\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
  assert.match(css, /@media\(max-width:600px\)\{\.product-quick-create/)
  assert.match(css, /\.products-savebar\{position:sticky/)
})
