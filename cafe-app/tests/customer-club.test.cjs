const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const cwd = process.cwd()
const sandbox = fs.mkdtempSync(path.join(__dirname, '.club-'))
process.chdir(sandbox)
let admin = false
const load = Module._load
Module._load = function(name, parent, main) {
  if (name === '@/lib/admin') return { adminCookieName: () => 'session', isAdminToken: () => admin }
  if (name === 'next/headers') return { cookies: () => ({ get: () => undefined }) }
  if (name.startsWith('@/')) name = path.join(root, 'src', name.slice(2))
  return load.call(this, name, parent, main)
}
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename)
const store = require('../src/lib/customer-club.ts')
const api = require('../src/app/api/customer-club/route.ts')
const adminApi = require('../src/app/api/admin/customer-club/route.ts')
const valid = { fullName: 'کاربر آزمایشی', phone: '۰۹۱۲۳۴۵۶۷۸۹' }
const post = body => api.POST(new Request('http://test/api/customer-club', { method: 'POST', body: JSON.stringify(body) }))
after(() => { Module._load = load; process.chdir(cwd); fs.rmSync(sandbox, { recursive: true, force: true }) })

test('club validates names and Iranian phones without a consent field', async () => {
  assert.equal(store.parseClubMember(valid).phone, '09123456789')
  assert.equal(store.parseClubMember({ ...valid, phone: '٠٩١٢٣٤٥٦٧٨٩' }).phone, '09123456789')
  for (const invalid of [null, {}, { ...valid, fullName: '' }, { ...valid, phone: '12345' }]) {
    assert.equal((await post(invalid)).status, 400)
  }
  const malformed = await api.POST(new Request('http://test', { method: 'POST', body: '{' }))
  assert.equal(malformed.status, 400)
})

test('registration persists members, deduplicates concurrently and never discloses membership', async () => {
  assert.deepEqual(await store.getClubMembers(), [])
  const responses = await Promise.all(Array.from({ length: 8 }, () => post(valid)))
  for (const response of responses) {
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { message: 'عضویت شما با موفقیت ثبت شد.' })
  }
  const members = await store.getClubMembers()
  assert.equal(members.length, 1)
  assert.equal(members[0].phone, '09123456789')
  assert.equal('smsConsent' in members[0], false)
  assert.equal('consentVersion' in members[0], false)
  assert.ok(members[0].createdAt)
  assert.equal(fs.statSync(path.join(sandbox, 'data/customer-club.json')).mode & 0o777, 0o600)
  await post({ ...valid, fullName: 'نام متفاوت' })
  assert.equal((await store.getClubMembers())[0].fullName, valid.fullName)
  assert.equal(api.GET, undefined)
})

test('member list and CSV require admin and CSV neutralizes formula injection', async () => {
  for (const suffix of ['', '?format=csv']) assert.equal((await adminApi.GET(new Request('http://test/api/admin/customer-club' + suffix))).status, 401)
  admin = true
  const list = await adminApi.GET(new Request('http://test/api/admin/customer-club'))
  assert.equal((await list.json()).length, 1)
  assert.equal(list.headers.get('Cache-Control'), 'no-store')
  const csv = await adminApi.GET(new Request('http://test/api/admin/customer-club?format=csv'))
  assert.match(csv.headers.get('Content-Disposition'), /attachment/)
  assert.match(await csv.text(), /09123456789/)
  const escaped = store.clubMembersCsv([{ fullName: '=SUM(1)', phone: '09123456789', createdAt: '2026-10-25' }])
  assert.ok(escaped.includes('"\'=SUM(1)"'))
  admin = false
})

test('mafia requests update existing members, persist new members and appear in admin exports', async () => {
  for (const mafiaInterest of ['true', 1, null]) assert.equal((await post({ ...valid, mafiaInterest })).status, 400)
  const before = (await store.getClubMembers())[0]
  assert.equal((await post({ ...valid, mafiaInterest: true })).status, 200)
  assert.equal((await post({ ...valid, mafiaInterest: true })).status, 200)
  await post({ ...valid, mafiaInterest: false })
  const members = await store.getClubMembers()
  assert.equal(members.length, 1)
  assert.equal(members[0].id, before.id)
  assert.equal(members[0].createdAt, before.createdAt)
  assert.equal(members[0].mafiaInterest, true)
  await post({ fullName: 'بازیکن مافیا', phone: '09121111111', mafiaInterest: true })
  admin = true
  try {
    const list = await (await adminApi.GET(new Request('http://test/api/admin/customer-club'))).json()
    assert.equal(list.length, 2)
    assert.ok(list.every(member => member.mafiaInterest === true))
    const csv = await (await adminApi.GET(new Request('http://test/api/admin/customer-club?format=csv'))).text()
    assert.match(csv, /درخواست تماس شب‌های مافیا/)
    assert.match(csv, /بله/)
  } finally { admin = false }
})

test('mafia deep link opens the club form and submits the contact request', async () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { CustomerClub } = require('../src/components/CustomerClub.tsx')
  const hooks = { useState: React.useState, useEffect: React.useEffect, useRef: React.useRef }
  const originals = { window: global.window, fetch: global.fetch, FormData: global.FormData }
  const states = [false, false, '', '', false]
  let index = 0, effect, listener, removed = false
  React.useState = () => { const position = index++; return [states[position], value => { states[position] = typeof value === 'function' ? value(states[position]) : value }] }
  React.useEffect = callback => { effect = callback }
  React.useRef = () => ({ current: false })
  global.window = { location: { hash: '' }, addEventListener: (name, fn) => { assert.equal(name, 'hashchange'); listener = fn }, removeEventListener: (name, fn) => { assert.equal(fn, listener); removed = true } }
  try {
    function render() { index = 0; return CustomerClub() }
    render()
    const cleanup = effect()
    assert.equal(states[0], false)
    window.location.hash = '#mafia-club'; listener()
    assert.equal(states[0], true)
    assert.equal(states[4], true)
    const tree = render()
    const html = renderToStaticMarkup(tree)
    assert.match(html, /id="mafia-club"/)
    assert.match(html, /aria-expanded="true"/)
    assert.match(html, /برای هماهنگی شب‌های مافیا با شما تماس بگیریم/)
    assert.match(html, /ثبت درخواست تماس/)
    let form
    function visit(node) {
      if (!node || typeof node !== 'object') return
      if (node.type === 'form') form = node
      React.Children.forEach(node.props?.children, visit)
    }
    visit(tree)
    global.FormData = class { get(name) { return valid[name] } }
    global.fetch = async (url, options) => {
      assert.equal(url, '/api/customer-club')
      assert.deepEqual(JSON.parse(options.body), { ...valid, mafiaInterest: true })
      return { ok: true, json: async () => ({}) }
    }
    let reset = false
    await form.props.onSubmit({ preventDefault() {}, currentTarget: { reset() { reset = true } } })
    assert.equal(reset, true)
    assert.match(states[2], /برای هماهنگی شب‌های مافیا/)
    global.fetch = async () => ({ ok: false, json: async () => ({ error: 'ثبت انجام نشد' }) })
    reset = false
    await form.props.onSubmit({ preventDefault() {}, currentTarget: { reset() { reset = true } } })
    assert.equal(reset, false)
    assert.equal(states[3], 'ثبت انجام نشد')
    cleanup(); assert.equal(removed, true)
  } finally {
    Object.assign(React, hooks)
    Object.assign(global, originals)
  }
})

test('club form has clear labels, unselected consent and responsive placement', () => {
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { CustomerClub } = require('../src/components/CustomerClub.tsx')
  const html = renderToStaticMarkup(React.createElement(CustomerClub))
  assert.match(html, /باشگاه مشتریان/)
  assert.match(html, /aria-expanded="false"/)
  assert.doesNotMatch(html, /با عضویت، از تخفیف‌ها|name="fullName"|name="phone"|smsConsent/)
  const source = fs.readFileSync(path.join(root, 'src/components/CustomerClub.tsx'), 'utf8')
  assert.match(source, /با عضویت، از تخفیف‌ها و پیشنهادهای ویژهٔ کافه باخبر شوید/)
  assert.match(source, /name="phone" type="tel"/)
  assert.doesNotMatch(source, /smsConsent|customer-club-consent/)
  const menu = fs.readFileSync(path.join(root, 'src/components/CafeMenu.tsx'), 'utf8')
  assert.ok(menu.indexOf('<CustomerClub/>') < menu.indexOf('<DigitalMenu/>'))
  assert.ok(menu.indexOf('<DigitalMenu/>') < menu.indexOf('<section className="menu-culture-card"'))
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /@media\(max-width:560px\)/)
  assert.match(css, /\.customer-club-fields\{grid-template-columns:1fr\}/)
})
