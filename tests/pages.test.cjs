const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const root = path.resolve(__dirname, '..')
const originalLoad = Module._load
Module._load = function(name, parent, main) {
  if (name.startsWith('@/')) name = path.join(root, 'src', name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename)
const storyWord = /استوری|story-strip|cafe-stories|api\/stories|admin\/stories|story-dialog|story-ring/

test('directions links open the registered cafe location in Balad', async () => {
  const url = 'https://balad.ir/p/13NKR5V00KB4NJ'
  const { PublicHeader } = require('../src/components/PublicHeader.tsx')
  const ContactPage = require('../src/app/(public)/contact/page.tsx').default
  const HomePage = require('../src/app/(public)/page.tsx').default
  for (const element of [React.createElement(PublicHeader), React.createElement(ContactPage), await HomePage()]) {
    const html = renderToStaticMarkup(element)
    assert.ok(html.includes(`href="${url}"`))
    assert.doesNotMatch(html, /href="\/contact" class="direction-link"/)
  }
})

test('entry offer is initially closed, accessible and limited to the public layout', () => {
  const { EntryOffer } = require('../src/components/EntryOffer.tsx')
  const html = renderToStaticMarkup(React.createElement(EntryOffer))
  assert.match(html, /<dialog[^>]*aria-label="پیشنهاد خانه برداشت/)
  assert.doesNotMatch(html, /<dialog[^>]*\sopen(?:=|\s|>)/)
  assert.match(html, /aria-label="بستن پیشنهاد"/)
  assert.match(html, /src="\/images\/acting-offer.jpeg"/)
  assert.match(html, /width="1055" height="1491"/)
  const layout = fs.readFileSync(path.join(root, 'src/app/(public)/layout.tsx'), 'utf8')
  assert.equal((layout.match(/<EntryOffer\s*\/>/g) || []).length, 1)
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'src/app/admin/layout.tsx'), 'utf8'), /EntryOffer/)
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /\.entry-offer>img\{[^}]*object-fit:contain/)
  assert.match(css, /\.entry-offer\{[^}]*max-width:min\(528px,calc\(100vw - 32px\)\)/)
  assert.match(css, /\.entry-offer-close\{[^}]*width:44px;height:44px/)
})

test('entry offer opens after 2500ms without an image load event, dismisses and restores scrolling', () => {
  const { EntryOffer } = require('../src/components/EntryOffer.tsx')
  const hooks = { useEffect: React.useEffect, useState: React.useState, useRef: React.useRef }
  const previousWindow = global.window
  const previousDocument = global.document
  const writes = []
  let opened = 0, closed = 0, timer, cleared
  const element = { showModal: () => opened++, close: () => closed++ }
  global.window = { setTimeout: (callback, delay) => { assert.equal(delay, 2500); timer = callback; return 7 }, clearTimeout: id => { cleared = id } }
  global.document = { body: { style: { overflow: 'auto' } } }
  function render(values) {
    const effects = []
    let index = 0
    React.useRef = () => ({ current: element })
    React.useState = () => { const position = index++; return [values[position], value => writes.push([position, value])] }
    React.useEffect = callback => effects.push(callback)
    return { tree: EntryOffer(), effects }
  }
  try {
    const initial = render([false, false])
    const clear = initial.effects[0]()
    assert.equal(initial.effects[1](), undefined)
    assert.equal(opened, 0)
    timer()
    assert.deepEqual(writes.pop(), [0, true])
    clear()
    assert.equal(cleared, 7)
    const ready = render([true, false])
    const cleanup = ready.effects[1]()
    assert.equal(opened, 1)
    assert.equal(document.body.style.overflow, 'hidden')
    ready.tree.props.children[0].props.onClick()
    assert.equal(closed, 1)
    ready.tree.props.onClose()
    assert.deepEqual(writes.pop(), [1, true])
    cleanup()
    assert.equal(document.body.style.overflow, 'auto')
    assert.equal(render([true, true]).effects[1](), undefined)
    assert.equal(opened, 1)
    assert.equal(initial.tree.props.children[1].props.onLoad, undefined)
    assert.equal(initial.tree.props.children[1].props.onError, undefined)
    initial.tree.props.onClick({ target: element, currentTarget: element })
    assert.equal(closed, 3)
  } finally {
    Object.assign(React, hooks)
    if (previousWindow === undefined) delete global.window; else global.window = previousWindow
    if (previousDocument === undefined) delete global.document; else global.document = previousDocument
  }
})

test('about chapters render in order with separate paragraphs, placeholders and correct destinations', () => {
  const { AboutWorld } = require('../src/components/AboutWorld.tsx')
  const html = renderToStaticMarkup(React.createElement(AboutWorld, { images: {} }))
  const articles = [...html.matchAll(/<article\b[^>]*id="([^"]+)"[^>]*>(.*?)<\/article>/gs)]
  assert.deepEqual(articles.map(match => match[1]), ['abouthouse', 'aboutcafe', 'aboutmafia'])
  assert.deepEqual(articles.map(match => (match[2].match(/<p(?:\s|>)/g) || []).length), [4, 4, 5])
  assert.equal((html.match(/class="world-photo-placeholder"/g) || []).length, 3)
  assert.doesNotMatch(html, /<img/)
  for (const href of ['/menu', '/menu#mafia-club', 'https://bardashtt.com/courses', '/culture', '/culture#memory-wall']) assert.ok(html.includes(`href="${href}"`), href)
  assert.match(html, /href="https:\/\/bardashtt\.com\/courses">آشنایی با دوره‌ها ‹<\/a>/)
  assert.doesNotMatch(html, /courses-pending|نشانی دوره‌ها به‌زودی اضافه می‌شود/)
  assert.match(html, /href="#abouthouse" aria-current="location">کلاس بازیگری<\/a>/)
  for (const copy of ['جایی برای دیدن، جایی برای ماندن', 'وقتی بالاخره کتاب را بست، هنوز داستانش تمام نشده بود؛ فقط برای اولین بار بعد از مدت‌ها، دلش نمی‌خواست عجله کند.', 'بازی هنوز شروع نشده بود که اولین نفر گفت: «من به همه اعتماد دارم.»', 'چند دقیقه بعد، همان آدم به همه مشکوک شده بود.', 'شاید بازیگری از همین‌جا شروع شود؛ از لحظه‌ای که می‌فهمی برای پیدا کردن خودت، گاهی باید جای دیگری بایستی.', 'بعد از خواندن، بخشی از این دنیا شو', 'برداشتت از یک کتاب را بنویس یا عکسی به یادگار روی دیوار بگذار.']) assert.ok(html.includes(copy), copy)
})

test('chapter images use valid CMS blocks and the wall has a matching anchor', () => {
  const { AboutWorld } = require('../src/components/AboutWorld.tsx')
  const { content } = require('../src/lib/validation.ts')
  const keys = ['aboutcafe', 'aboutmafia', 'abouthouse']
  const blocks = Object.fromEntries(keys.map(key => [key, { title: '', body: '', font: 'Noto Naskh Arabic', size: 54, position: 'center', image: `/uploads/${key}.webp` }]))
  assert.deepEqual(content(blocks), blocks)
  const html = renderToStaticMarkup(React.createElement(AboutWorld, { images: Object.fromEntries(keys.map(key => [key, blocks[key].image])) }))
  assert.equal((html.match(/<img /g) || []).length, 3)
  assert.doesNotMatch(html, /world-photo-placeholder/)
  for (const key of keys) assert.ok(html.includes(`src="/uploads/${key}.webp"`))
  const admin = fs.readFileSync(path.join(root, 'src/app/admin/content/page.tsx'), 'utf8')
  for (const key of keys) assert.ok(admin.includes(`id: '${key}'`))
  assert.match(fs.readFileSync(path.join(root, 'src/components/MemoryWall.tsx'), 'utf8'), /<section id="memory-wall"/)
})

test('about layout keeps mobile single-column, desktop zigzag and motion accessibility contracts', () => {
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /\.world-chapter\{[^}]*grid-template-columns:minmax\(0,1fr\)/)
  assert.match(css, /@media\(min-width:900px\)\{\.world-chapter/)
  assert.match(css, /\.world-chapter:nth-child\(even\) \.world-photo\{grid-column:2;grid-row:1\}/)
  assert.match(css, /@media\(max-width:400px\)\{\.about-world\{padding-left:14px;padding-right:14px\}/)
  assert.match(css, /\.world-story>p\{[^}]*line-height:2/)
  assert.match(css, /\.world-invitation>div\{[^}]*flex-wrap:wrap/)
  assert.match(css, /\.world-shortcuts\{[^}]*flex-wrap:wrap/)
  assert.match(css, /\.world-reveal\.world-visible\{opacity:1;transform:none\}/)
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/)
  const source = fs.readFileSync(path.join(root, 'src/components/AboutWorld.tsx'), 'utf8')
  assert.match(source, /new IntersectionObserver/)
  assert.match(source, /scrollIntoView/)
  assert.match(source, /window.addEventListener\('scroll', update, \{ passive: true \}\)/)
  assert.match(source, /window.removeEventListener\('scroll', update\)/)
})

test('public events page and navigation are removed while event management stays available', () => {
  assert.equal(fs.existsSync(path.join(root, 'src/app/(public)/events/page.tsx')), false)
  const { PublicHeader } = require('../src/components/PublicHeader.tsx')
  const header = renderToStaticMarkup(React.createElement(PublicHeader))
  assert.doesNotMatch(header, /href="\/(?:events|#events)"|>رویدادها</)
  assert.match(header, /href="\/">خانه</)
  const { AboutWorld } = require('../src/components/AboutWorld.tsx')
  const about = renderToStaticMarkup(React.createElement(AboutWorld, { images: {} }))
  assert.doesNotMatch(about, /href="\/events"/)
  assert.match(about, /href="\/menu#mafia-club">شرکت در شب‌های مافیا ‹</)
  for (const file of ['src/app/admin/events/page.tsx', 'src/app/api/admin/events/route.ts']) assert.ok(fs.existsSync(path.join(root, file)))
})

test('menu heading uses a locally served calligraphic font without changing other headings', () => {
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /@font-face\{font-family:"Menu Amiri";font-style:normal;font-weight:700;[^}]*src:url\('\/fonts\/amiri-bold.ttf'\)/)
  assert.match(css, /\.cinematic-site \.menu-intro h1\{--font-display:"Menu Amiri",serif;letter-spacing:normal;font-synthesis:none;/)
  assert.match(css, /\.atelier-hero h1,\.menu-intro h1,[^{]+\{font-family:var\(--font-display\);font-weight:700/)
  const font = fs.readFileSync(path.join(root, 'public/fonts/amiri-bold.ttf'))
  assert.equal(font.readUInt32BE(0), 0x00010000)
})

test('menu heading stays on one line with container-responsive sizing', () => {
  const { DigitalMenu } = require('../src/components/DigitalMenu.tsx')
  const html = renderToStaticMarkup(React.createElement(DigitalMenu))
  assert.match(html, /<h1>هرچه امروز روی بار داریم\.<\/h1>/)
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /\.cinematic-site \.menu-intro>div\{width:100%;min-width:0;container-type:inline-size\}/)
  assert.match(css, /\.cinematic-site \.menu-intro h1\{[^}]*font-size:clamp\(16px,9cqi,59px\);white-space:nowrap/)
})

test('category tiles use lightweight mockup photos and keep unknown categories accessible', () => {
  const { CategoryTiles } = require('../src/components/CategoryTiles.tsx')
  const categories = ['همه', 'قهوه', 'آیس کافی', 'نوشیدنی سرد', 'دمنوش', 'چای', 'کتاب', 'فرنچ فرایز', 'پاستا', 'دسته جدید']
  const html = renderToStaticMarkup(React.createElement(CategoryTiles, { categories, active: 'قهوه', onSelect: () => {}, ariaLabel: 'دسته‌بندی منو' }))
  assert.equal((html.match(/<button[^>]*aria-pressed=/g) || []).length, categories.length)
  assert.equal((html.match(/<img /g) || []).length, 8)
  assert.match(html, /class="category-tile is-active" aria-pressed="true"[^>]*>.*?src="\/images\/categories\/coffee.webp"/)
  assert.match(html, /category-tile-label">همه محصولات</)
  assert.match(html, /category-tile-label">دسته جدید</)
  for (const name of ['coffee', 'iced-coffee', 'tea', 'book', 'fries', 'pasta']) {
    const asset = fs.readFileSync(path.join(root, `public/images/categories/${name}.webp`))
    assert.equal(asset.toString('ascii', 8, 12), 'WEBP')
    assert.ok(asset.length < 20000)
  }
  assert.match(html, /alt="" width="320" height="400" loading="lazy" decoding="async"/)
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.match(css, /\.category-tile-media\{[^}]*aspect-ratio:4\/5/)
  assert.match(css, /\.category-tile-label\{[^}]*white-space:normal/)
  assert.match(css, /\.category-tile.is-active\{[^}]*border-color:#8a5a2b/)
})

test('every current menu category has its own photo, including distinct tea and herbal tea', () => {
  const { CategoryTiles } = require('../src/components/CategoryTiles.tsx')
  const expected = {
    'قهوه': 'coffee', 'آیس کافی': 'iced-coffee', 'دمنوش': 'tea', 'چای': 'black-tea',
    'کتاب': 'book', 'فرنچ فرایز': 'fries', 'پاستا': 'pasta', 'کیک و دسر': 'cake',
    'تست برگر': 'toast-burger', 'نوشیدنی گرم': 'hot-chocolate', 'اسنک': 'snack',
    'صبحانه': 'breakfast', 'اسموتی و آبمیوه': 'smoothie', 'شیک': 'shake',
  }
  assert.equal(new Set(Object.values(expected)).size, Object.keys(expected).length)
  for (const [category, image] of Object.entries(expected)) {
    const html = renderToStaticMarkup(React.createElement(CategoryTiles, { categories: [category], active: category, onSelect: () => {}, ariaLabel: 'منو' }))
    assert.ok(html.includes(`src="/images/categories/${image}.webp"`), category)
    assert.equal((html.match(/<img /g) || []).length, 1, category)
    const asset = fs.readFileSync(path.join(root, `public/images/categories/${image}.webp`))
    assert.equal(asset.toString('ascii', 8, 12), 'WEBP')
    assert.ok(asset.length < 20000)
  }
  assert.notDeepEqual(fs.readFileSync(path.join(root, 'public/images/categories/tea.webp')), fs.readFileSync(path.join(root, 'public/images/categories/black-tea.webp')))
})

test('category tile selection still calls the menu filter', () => {
  const { CategoryTiles } = require('../src/components/CategoryTiles.tsx')
  const previous = React.useRef
  const selected = []
  try {
    React.useRef = () => ({ current: null })
    const tree = CategoryTiles({ categories: ['همه', 'قهوه'], active: 'همه', onSelect: category => selected.push(category), ariaLabel: 'منو' })
    tree.props.children[1].props.children[1].props.onClick()
    assert.deepEqual(selected, ['قهوه'])
  } finally { React.useRef = previous }
})

test('menu selection scrolls after filtering, including repeated selections and reduced motion', () => {
  const { DigitalMenu } = require('../src/components/DigitalMenu.tsx')
  const hooks = { useState: React.useState, useMemo: React.useMemo, useEffect: React.useEffect, useRef: React.useRef }
  const previousWindow = global.window
  const events = []
  let reducedMotion = false
  const grid = { scrollIntoView: options => events.push(['scroll', options]) }
  try {
    React.useState = initial => [initial, value => events.push(['select', value])]
    React.useMemo = calculate => calculate()
    React.useEffect = () => {}
    React.useRef = () => ({ current: grid })
    global.window = { matchMedia: query => { assert.equal(query, '(prefers-reduced-motion: reduce)'); return { matches: reducedMotion } } }
    const tree = DigitalMenu()
    const select = tree.props.children[1].props.children[0].props.onSelect
    assert.equal(tree.props.children[2].ref.current, grid)
    assert.deepEqual(events, [])
    select('قهوه')
    select('قهوه')
    reducedMotion = true
    select('همه')
    assert.deepEqual(events, [
      ['select', 'قهوه'], ['scroll', { behavior: 'smooth', block: 'start' }],
      ['select', 'قهوه'], ['scroll', { behavior: 'smooth', block: 'start' }],
      ['select', 'همه'], ['scroll', { behavior: 'instant', block: 'start' }],
    ])
    const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
    assert.match(css, /\.cinematic-site \.menu-grid\{scroll-margin-top:110px\}/)
  } finally {
    Object.assign(React, hooks)
    if (previousWindow === undefined) delete global.window; else global.window = previousWindow
  }
})

test('culture and menu have no story entry points or story copy', () => {
  const { Reflections } = require('../src/components/Reflections.tsx')
  const { CafeMenu } = require('../src/components/CafeMenu.tsx')
  const { DigitalMenu } = require('../src/components/DigitalMenu.tsx')
  const culture = renderToStaticMarkup(React.createElement(Reflections, { initialItems: [] }))
  const menu = renderToStaticMarkup(React.createElement(CafeMenu))
  for (const html of [culture, menu]) assert.doesNotMatch(html, storyWord)
  assert.ok(menu.includes(renderToStaticMarkup(React.createElement(DigitalMenu))))
  assert.match(menu, /تا سفارشت می‌رسد، یک برداشت بنویس/)
  assert.match(menu, />برداشت من</)
  assert.match(menu, /دیدن دیوار برداشت‌ها/)
  assert.doesNotMatch(menu, /qr-box|برای باز کردن منو، اسکن کنید/)
  assert.equal((menu.match(/class="menu-card"/g) || []).length, (renderToStaticMarkup(React.createElement(DigitalMenu)).match(/class="menu-card"/g) || []).length)
  assert.doesNotMatch(culture, /reflection-tools|جدیدترین|محبوب‌ترین/)
})

test('public menu hides book categories and products without mutating the catalog', () => {
  const { DigitalMenu } = require('../src/components/DigitalMenu.tsx')
  const previous = React.useState
  const catalog = [
    { id: 'visible-coffee', name: 'قهوه آزمایشی', category: 'قهوه', price: 100000, available: true, description: '' },
    { id: 'hidden-book', name: 'کتاب آزمایشی', category: 'کتاب', price: 200000, available: true, description: '' },
  ]
  try {
    for (const query of ['', 'کتاب']) {
      let index = 0
      React.useState = initial => { const position = index++; return previous(position === 2 ? catalog : position === 1 ? query : initial) }
      const html = renderToStaticMarkup(React.createElement(DigitalMenu))
      assert.doesNotMatch(html, /category-tile-label">کتاب<|کتاب آزمایشی|\/categories\/book.webp/)
      if (!query) assert.match(html, /قهوه آزمایشی/)
    }
    assert.equal(catalog.length, 2)
    assert.equal(catalog[1].category, 'کتاب')
  } finally { React.useState = previous }
})

test('menu removes the floating reflection entry while keeping the inline composer', () => {
  const { CafeMenu } = require('../src/components/CafeMenu.tsx')
  const html = renderToStaticMarkup(React.createElement(CafeMenu))
  assert.doesNotMatch(html, /menu-reflection-fab|برداشتت را بنویس/)
  assert.match(html, /class="menu-culture-primary"[^>]*>برداشت من</)
  const source = fs.readFileSync(path.join(root, 'src/components/CafeMenu.tsx'), 'utf8')
  assert.doesNotMatch(source, /createPortal|menu-reflection-fab|addEventListener/)
  assert.match(source, /<ReflectionComposer open=\{open\}/)
})

test('story code, routes, assets and scheduling are removed and no other module references them', () => {
  for (const file of ['src/lib/story-input.ts', 'src/lib/story-store.cjs', 'src/lib/story-store.d.cts', 'src/lib/stories.ts', 'src/components/CafeStories.tsx', 'scripts/cleanup-stories.cjs', 'tests/stories.test.cjs', 'tests/menu-culture.test.cjs']) assert.equal(fs.existsSync(path.join(root, file)), false, file)
  for (const directory of ['src/app/api/stories', 'src/app/api/admin/stories', 'src/app/admin/stories']) assert.equal(fs.existsSync(path.join(root, directory)), false, directory)
  const sources = []
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const location = path.join(directory, entry.name)
      if (entry.isDirectory()) walk(location)
      else if (/\.(ts|tsx|cjs|mjs|js|json)$/.test(entry.name)) sources.push(location)
    }
  }
  walk(path.join(root, 'src'))
  sources.push(path.join(root, 'package.json'))
  for (const file of sources) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /Story|stories/, path.relative(root, file))
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8')
  assert.doesNotMatch(css, /\.story-|\.cafe-stories|@keyframes story/)
})
