'use client'

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react'
import { ProductIcon } from '@/components/ProductIcon'
import { getProductCategories, Product, toman } from '@/lib/data'
import { ProductCategorySelect } from '@/components/ProductCategorySelect'
import { parseProductRows, productNumber } from '@/lib/product-import'
import { withCafeBase } from '@/lib/cafe-path'

const blank: Product = { id: '', name: '', category: 'قهوه', price: 0, description: '', available: true, stock: 20, mark: '' }
const PAGE_SIZE = 24

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [draft, setDraft] = useState<Product>(blank)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('همه')
  const [page, setPage] = useState(0)
  const [bulk, setBulk] = useState('')
  const [bulkCategory, setBulkCategory] = useState('قهوه')
  const [bulkStock, setBulkStock] = useState(20)
  const [preview, setPreview] = useState<ReturnType<typeof parseProductRows> | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const saving = useRef(false)

  async function load() {
    setLoading(true); setError('')
    try {
      const response = await fetch('/cafe/api/admin/products', { cache: 'no-store' })
      if (!response.ok) throw new Error('دریافت محصولات انجام نشد؛ دوباره تلاش کنید یا وارد پنل شوید.')
      setProducts(await response.json()); setLoaded(true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  useEffect(() => {
    if (!dirty) return
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function update(id: string, changes: Partial<Product>) {
    setProducts(current => current.map(product => product.id === id ? { ...product, ...changes } : product))
    setDirty(true); setNotice('')
  }

  async function persist(next: Product[], message: string) {
    if (saving.current) return false
    saving.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch('/cafe/api/admin/products', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'ذخیره‌سازی انجام نشد.')
      setProducts(result); setDirty(false); setNotice(message)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد؛ اطلاعات فرم حفظ شده است.')
      return false
    } finally { saving.current = false; setBusy(false) }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!draft.name.trim() || !Number.isSafeInteger(draft.price) || draft.price <= 0 || !Number.isSafeInteger(draft.stock) || draft.stock < 0) { setError('نام، قیمت صحیح و موجودی معتبر وارد کنید.'); return }
    const next = { ...draft, id: crypto.randomUUID(), name: draft.name.trim(), available: draft.stock > 0 }
    if (await persist([next, ...products], 'محصول ذخیره شد و در منو و فروشگاه قابل نمایش است.')) {
      setDraft({ ...blank, category: draft.category, stock: draft.stock })
      setQuery(''); setFilter('همه'); setPage(0)
      nameInput.current?.focus()
    }
  }

  async function addBulk() {
    if (!preview || preview.errors.length) return
    const next = preview.products.map(product => ({ ...product, id: crypto.randomUUID() }))
    if (await persist([...next, ...products], `${next.length.toLocaleString('fa-IR')} محصول ذخیره شد.`)) {
      setBulk(''); setPreview(null); setQuery(''); setFilter('همه'); setPage(0)
    }
  }

  async function upload(id: string, event: ChangeEvent<HTMLInputElement>, field: 'image' | 'video') {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length || saving.current) return
    saving.current = true; setBusy(true); setError('')
    try {
      const form = new FormData()
      files.forEach(file => form.append('files', file))
      const response = await fetch('/cafe/api/admin/upload', { method: 'POST', body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'بارگذاری انجام نشد.')
      const changes = field === 'image' ? { image: result.urls[0], images: result.urls } : { video: result.url }
      const next = products.map(product => product.id === id ? { ...product, ...changes } : product)
      setProducts(next); setDirty(true)
      saving.current = false; setBusy(false)
      await persist(next, field === 'image' ? 'عکس محصول ذخیره شد.' : 'فیلم محصول ذخیره شد.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ارتباط برقرار نشد.') }
    finally { saving.current = false; setBusy(false) }
  }

  const categories = getProductCategories([...products, { category: draft.category }, { category: bulkCategory }])
  const productCategories = categories.filter(item => item !== 'همه')
  const normalizeSearch = (value: string) => value.trim().toLocaleLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
  const searchTerm = normalizeSearch(query)
  const filtered = products.filter(product => (filter === 'همه' || product.category === filter) && [product.name, product.category, product.description].some(value => normalizeSearch(value).includes(searchTerm)))
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1))
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  return <section className="admin-page products-workspace">
    <p className="eyebrow">فروشگاه و موجودی</p><h1>مدیریت محصولات</h1>
    <p className="admin-copy">ثبت تکی و گروهی مستقیماً ذخیره می‌شود. قیمت‌ها به تومان هستند؛ موجودی صفر یعنی ناموجود.</p>
    {error && <div className="products-error" role="alert">{error}{loading ? null : !products.length && <button type="button" onClick={load}>دریافت دوباره محصولات</button>}</div>}
    <p className="products-notice" role="status" aria-live="polite">{notice}</p>
    {loading ? <p role="status">در حال دریافت محصولات…</p> : loaded && <>
      <fieldset className="products-editor" disabled={busy}>
        <form className="product-quick-create admin-panel" onSubmit={add}>
          <h2>ثبت سریع محصول</h2>
          <label>نام محصول<input ref={nameInput} required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
          <ProductCategorySelect value={draft.category} options={productCategories} onChange={category => setDraft({ ...draft, category })}/>
          <label>قیمت (تومان)<input required inputMode="numeric" value={draft.price || ''} onChange={event => setDraft({ ...draft, price: productNumber(event.target.value) })}/></label>
          <label>تعداد موجودی<input type="number" required min="0" step="1" value={draft.stock} onChange={event => setDraft({ ...draft, stock: Number(event.target.value) })}/></label>
          <button className="save" type="submit">{busy ? 'در حال ذخیره…' : 'ثبت و ذخیره محصول'}</button>
          <small className="product-image-help">بعد از ثبت محصول، دکمهٔ افزودن عکس روی کارت آن نمایش داده می‌شود.</small>
        </form>
        <details className="products-bulk admin-panel">
          <summary>ثبت گروهی؛ کپی از اکسل یا Google Sheets</summary>
          <p>ستون‌ها به‌ترتیب: نام محصول، قیمت، دسته‌بندی، موجودی، توضیحات. دو ستون اول الزامی‌اند؛ بقیه اختیاری. بدون عنوان ستون‌ها کپی کنید. اعداد فارسی و قیمت‌های دارای جداکننده هم پذیرفته می‌شوند.</p>
          <div className="products-bulk-defaults"><ProductCategorySelect label="دسته‌بندی پیش‌فرض" value={bulkCategory} options={productCategories} onChange={category => { setBulkCategory(category); setPreview(null) }}/><label>موجودی پیش‌فرض<input type="number" min="0" step="1" value={bulkStock} onChange={event => { setBulkStock(Number(event.target.value)); setPreview(null) }}/></label></div>
          <label>ردیف‌های محصولات<textarea rows={6} value={bulk} placeholder={'اسپرسو\t۸۵۰۰۰\nکاپوچینو\t۱۲۰۰۰۰'} onChange={event => { setBulk(event.target.value); setPreview(null) }}/></label>
          <button type="button" className="save" onClick={() => setPreview(parseProductRows(bulk, bulkCategory, bulkStock))}>بررسی و پیش‌نمایش</button>
          {preview && <div className="products-import-preview">
            {preview.errors.length > 0 && <div className="products-error" role="alert">{preview.errors.map(message => <p key={message}>{message}</p>)}<p>ابتدا ردیف‌های خطادار را اصلاح کنید؛ هیچ محصولی ثبت نشده است.</p></div>}
            <p>{preview.products.length.toLocaleString('fa-IR')} محصول آمادهٔ ثبت</p>
            <div className="products-table-scroll"><table><thead><tr><th>نام</th><th>دسته</th><th>قیمت</th><th>موجودی</th></tr></thead><tbody>{preview.products.map((product, index) => <tr key={index}><td>{product.name}</td><td>{product.category}</td><td>{toman(product.price)}</td><td>{product.stock.toLocaleString('fa-IR')}</td></tr>)}</tbody></table></div>
            <button type="button" className="save" disabled={!!preview.errors.length || !preview.products.length} onClick={addBulk}>ثبت و ذخیرهٔ همهٔ ردیف‌ها</button>
          </div>}
        </details>
        <div className="products-toolbar"><label>جستجوی محصولات<input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(0) }} placeholder="نام، دسته‌بندی یا توضیحات…"/></label><label>دسته‌بندی<select value={filter} onChange={event => { setFilter(event.target.value); setPage(0) }}>{categories.map(item => <option key={item}>{item}</option>)}</select></label><span>{filtered.length.toLocaleString('fa-IR')} از {products.length.toLocaleString('fa-IR')} محصول</span></div>
        <div className="product-admin-grid">{visible.map(product => <article className="product-admin-card" key={product.id}>
          <div className="product-admin-media">{product.image ? <img src={withCafeBase(product.image)} alt={`تصویر ${product.name}`} loading="lazy"/> : <ProductIcon category={product.category}/>}</div>
          <div className="product-media-quick-actions"><label className="product-image-upload">افزودن عکس<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={event => upload(product.id, event, 'image')}/></label>{product.images && product.images.length > 0 && <small>{product.images.length.toLocaleString('fa-IR')} عکس</small>}</div>
          <div className="product-admin-fields">
            <label>نام محصول<input required value={product.name} onChange={event => update(product.id, { name: event.target.value })}/></label>
            <ProductCategorySelect value={product.category} options={productCategories} onChange={category => update(product.id, { category })}/>
            <label>قیمت (تومان)<input inputMode="numeric" value={product.price || ''} onChange={event => update(product.id, { price: productNumber(event.target.value) })}/><em>{Number.isFinite(product.price) ? toman(product.price) : 'قیمت نامعتبر'}</em></label>
            <label>تعداد موجودی<input type="number" min="0" step="1" value={product.stock} onChange={event => { const stock = Number(event.target.value); update(product.id, { stock, available: stock > 0 }) }}/></label>
            <details><summary>توضیحات و رسانه</summary><label>توضیحات<textarea value={product.description} onChange={event => update(product.id, { description: event.target.value })}/></label><div className="media-actions"><label>فیلم<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={event => upload(product.id, event, 'video')}/></label></div>{product.video && <small>فیلم اضافه شده</small>}</details>
            <button type="button" className={product.available ? 'toggle on' : 'toggle'} disabled={!product.stock} onClick={() => update(product.id, { available: !product.available })}>{product.available ? 'موجود و فعال' : 'ناموجود / غیرفعال'}</button>
          </div>
        </article>)}</div>
        {!visible.length && <p>محصولی برای نمایش وجود ندارد.</p>}
        {filtered.length > PAGE_SIZE && <nav className="products-pagination" aria-label="صفحه‌بندی محصولات"><button type="button" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>قبلی</button><span>صفحهٔ {(currentPage + 1).toLocaleString('fa-IR')} از {Math.ceil(filtered.length / PAGE_SIZE).toLocaleString('fa-IR')}</span><button type="button" disabled={(currentPage + 1) * PAGE_SIZE >= filtered.length} onClick={() => setPage(currentPage + 1)}>بعدی</button></nav>}
      </fieldset>
      <div className="products-savebar"><span>{busy ? 'در حال ذخیره…' : dirty ? 'تغییرات ذخیره‌نشده دارید' : 'همهٔ تغییرات ذخیره شده‌اند'}</span><button type="button" className="save" disabled={busy || !dirty} onClick={() => persist(products, 'تغییرات محصولات ذخیره شد.')}>ذخیره تغییرات</button></div>
    </>}
  </section>
}
