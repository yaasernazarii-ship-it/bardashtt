'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ProductIcon } from '@/components/ProductIcon'
import { CategoryTiles } from '@/components/CategoryTiles'
import { getProductCategories, initialProducts, toman } from '@/lib/data'

export function DigitalMenu() {
  const [category, setCategory] = useState('همه')
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState(initialProducts)
  const productsGrid = useRef<HTMLElement>(null)

  function selectCategory(nextCategory: string) {
    flushSync(() => setCategory(nextCategory))
    productsGrid.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
  }
  useEffect(() => {
    let mounted = true
    const refresh = () => { fetch('/cafe/api/products', { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } }).then(response => { if (!response.ok) throw new Error('products'); return response.json() }).then(products => { if (mounted) setCatalog(products) }).catch(() => undefined) }
    refresh()
    const interval = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => { mounted = false; window.clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [])
  const menuCatalog = useMemo(() => catalog.filter(product => product.category.trim() !== 'کتاب'), [catalog])
  const categories = getProductCategories(menuCatalog).filter(item => item !== 'کتاب')
  const products = useMemo(() => menuCatalog.filter(product => (category === 'همه' || product.category === category) && product.name.includes(query)), [category, query, menuCatalog])
  return <><section className="menu-intro"><div><p className="eyebrow">منوی دیجیتال خانهٔ برداشت</p><h1>هرچه امروز روی بار داریم.</h1><p>برای سفارش حضوری، کافی است انتخابتان را به باریستا بگویید.</p></div></section><section className="menu-controls"><CategoryTiles categories={categories} active={category} onSelect={selectCategory} ariaLabel="دسته‌بندی منو"/><label className="menu-search"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.7"/><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg><input aria-label="جستجو در منو" value={query} onChange={event => setQuery(event.target.value)} placeholder="جست‌وجوی محصولات در منو…"/></label></section><section ref={productsGrid} className="menu-grid">{products.map(product=><article className="menu-card" key={product.id}><div className="menu-mark"><ProductIcon category={product.category} /></div><div><div className="card-top"><span className={product.available ? 'available' : 'unavailable'}>{product.available ? product.featured ? 'پیشنهاد برداشت' : 'موجود' : 'ناموجود'}</span><small>{product.category}</small>{product.discountPercent ? <b className="discount-badge">{product.discountPercent.toLocaleString('fa-IR')}٪ تخفیف</b> : null}</div><h2>{product.name}</h2><p>{product.description}</p>{product.discountPercent ? <div className="menu-discount-price"><del>{toman(product.price)}</del><b>{toman(Math.round(product.price * (100 - product.discountPercent) / 100))}</b></div> : <b>{toman(product.price)}</b>}</div></article>)}</section></>
}
