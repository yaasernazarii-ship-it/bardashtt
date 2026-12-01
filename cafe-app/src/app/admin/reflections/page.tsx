'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { ReflectionFields } from '@/components/ReflectionFields'
import { selectReflections, type Reflection } from '@/lib/reflection-input'

export default function ReflectionsAdminPage() {
  const [items, setItems] = useState<Reflection[]>([])
  const [editing, setEditing] = useState<Reflection | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [unauthorized, setUnauthorized] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch('/cafe/api/admin/reflections', { cache: 'no-store' })
        if (response.status === 401) { setUnauthorized(true); return }
        if (!response.ok) throw new Error('دریافت برداشت‌ها انجام نشد.')
        setItems(await response.json())
      } catch { setError('دریافت برداشت‌ها انجام نشد؛ صفحه را دوباره بارگذاری کنید.') }
      finally { setLoading(false) }
    }
    load()
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || saving) return
    setSaving(true); setError(''); setMessage('')
    try {
      const response = await fetch(`/cafe/api/admin/reflections/${editing.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editing) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'ویرایش انجام نشد.')
      setItems(current => current.map(item => item.id === data.id ? data : item)); setEditing(null); setMessage('برداشت ویرایش شد.')
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد.') }
    finally { setSaving(false) }
  }

  async function remove(item: Reflection) {
    if (saving || !window.confirm(`برداشت کتاب «${item.book}» حذف شود؟`)) return
    setSaving(true); setError(''); setMessage('')
    try {
      const response = await fetch(`/cafe/api/admin/reflections/${item.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('حذف انجام نشد.')
      setItems(current => current.filter(entry => entry.id !== item.id)); if (editing?.id === item.id) setEditing(null)
      setMessage('برداشت حذف شد.')
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد.') }
    finally { setSaving(false) }
  }

  return <section className="admin-page reflection-admin"><p className="eyebrow">کتاب و فرهنگ</p><h1>مدیریت برداشت‌ها</h1><p className="admin-copy">فهرست همهٔ برداشت‌های منتشرشده؛ ویرایش و حذف بلافاصله اعمال می‌شود.</p><Link href="/cafe/culture" className="atelier-text-link">مشاهدهٔ صفحهٔ کتاب و فرهنگ</Link><p role="status" className="reflection-success">{message}</p><p role="alert" className="reflection-error">{error}</p>{loading && <p role="status">در حال دریافت برداشت‌ها…</p>}{unauthorized && <p>برای مدیریت برداشت‌ها <Link href="/cafe/admin/login">وارد پنل شوید</Link>.</p>}
    {editing && <form className="reflection-form" onSubmit={save}><h2>ویرایش برداشت</h2><ReflectionFields value={editing} onChange={value => setEditing({ ...editing, ...value })}/><div className="reflection-admin-actions"><button className="reflection-primary" disabled={saving}>ذخیره تغییرات</button><button type="button" disabled={saving} onClick={() => setEditing(null)}>انصراف</button></div></form>}
    <div className="reflection-grid">{selectReflections(items, '', 'newest').map(item => <article className="reflection-card" key={item.id}><h2>{item.book}</h2><p>نویسنده: {item.author}</p><h3>بخشی که دوستش داشتم</h3><blockquote>{item.excerpt}</blockquote><h3>برداشت من</h3><p className="reflection-text">{item.interpretation}</p><p>{item.fullName || 'مهمان'} · <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' })}</time> · {item.likes.toLocaleString('fa-IR')} لایک</p><div className="reflection-admin-actions"><button type="button" disabled={saving} onClick={() => setEditing(item)}>ویرایش</button><button type="button" className="reflection-delete" disabled={saving} onClick={() => remove(item)}>حذف</button></div></article>)}</div>
    {!loading && !unauthorized && !error && !items.length && <p>هنوز برداشتی ثبت نشده است.</p>}
  </section>
}
