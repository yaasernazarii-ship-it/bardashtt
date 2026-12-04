'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Product } from '@/lib/data'
import { toman } from '@/lib/data'

export default function AdminDashboardPage() {
  const router = useRouter()
  const [products, setProducts] = useState<Product[]>([])
  const [status, setStatus] = useState('')

  useEffect(() => { fetch('/cafe/api/admin/products').then(async response => { if (response.status === 401) return router.replace('/admin/login'); setProducts(await response.json()) }) }, [router])

  function update(id: string, changes: Partial<Product>) { setProducts(current => current.map(product => product.id === id ? { ...product, ...changes } : product)) }
  async function save() { const response = await fetch('/cafe/api/admin/products', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(products) }); setStatus(response.ok ? 'تغییرات در فروشگاه ذخیره شد.' : 'ذخیره‌سازی انجام نشد.') }
  async function logout() { await fetch('/cafe/api/admin/logout', { method: 'POST' }); router.push('/admin/login') }

  return <main className="admin-real"><header><div><p>کافه‌کتاب برداشت</p><h1>مدیریت فروشگاه</h1></div><button onClick={logout}>خروج</button></header><section className="admin-real-intro"><div><b>{products.length.toLocaleString('fa-IR')}</b><span>محصول در کاتالوگ</span></div><p>تغییرات این صفحه مستقیماً در منبع دادهٔ فروشگاه ذخیره می‌شود.</p></section><section className="admin-products"><div className="admin-products-head"><div><p>کاتالوگ فروشگاه</p><h2>محصولات و موجودی</h2></div><button onClick={save}>ذخیره تغییرات</button></div>{status && <small className="admin-status">{status}</small>}<div className="admin-table"><div className="admin-table-head"><span>محصول</span><span>قیمت</span><span>موجودی</span></div>{products.map(product => <article key={product.id}><div><b>{product.name}</b><small>{product.category}</small></div><label><input type="number" value={product.price} onChange={event => update(product.id, { price: Number(event.target.value) })}/><span>{toman(product.price)}</span></label><button className={product.available ? 'stock active' : 'stock'} onClick={() => update(product.id, { available: !product.available })}>{product.available ? 'موجود' : 'ناموجود'}</button></article>)}</div></section></main>
}
