'use client'

import { FormEvent, useEffect, useState } from 'react'
import { parseMemoryCaption, type Memory } from '@/lib/memory-wall'

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric' })

export default function AdminMemoriesPage() {
  const [items, setItems] = useState<Memory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<{ id: string; caption: string } | null>(null)
  const [busy, setBusy] = useState('')

  useEffect(() => {
    fetch('/cafe/api/admin/memories', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error(response.status === 401 ? 'برای مدیریت دیوار خاطرات وارد حساب مدیر شوید.' : 'دریافت خاطره‌ها انجام نشد.')
      setItems(await response.json())
    }).catch(error => setError(error.message)).finally(() => setLoading(false))
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || busy) return
    const caption = parseMemoryCaption(editing.caption)
    if (caption === null) { setError('کپشن حداکثر ۱۲۰ کاراکتر باشد.'); return }
    setBusy(editing.id); setError('')
    try {
      const response = await fetch(`/cafe/api/admin/memories/${editing.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caption }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'ویرایش انجام نشد.')
      setItems(current => current.map(item => item.id === result.id ? result : item)); setEditing(null)
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد.') }
    finally { setBusy('') }
  }

  async function remove(item: Memory) {
    if (busy || !window.confirm('این عکس و کپشنش از دیوار برداشته شود؟')) return
    setBusy(item.id); setError('')
    try {
      const response = await fetch(`/cafe/api/admin/memories/${item.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error((await response.json()).error || 'حذف انجام نشد.')
      setItems(current => current.filter(memory => memory.id !== item.id))
      if (editing?.id === item.id) setEditing(null)
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد.') }
    finally { setBusy('') }
  }

  return <section className="admin-page"><h1>دیوار خاطرات</h1><p className="admin-copy">کپشن‌ها را ویرایش کنید یا عکسی را از دیوار بردارید؛ عکس‌ها به‌طور خودکار پاک نمی‌شوند.</p><p className="reflection-error" role="alert">{error}</p>{loading ? <p role="status">در حال دریافت…</p> : !items.length && <p>هنوز خاطره‌ای روی دیوار نیست.</p>}<div className="memory-admin-grid">{items.map(item => <article className="memory-admin-card" key={item.id}><img src={`/cafe/api/memories/${item.id}/image`} alt={item.caption || 'عکس دیوار خاطرات'} width={item.width} height={item.height}/><small>{dateLabel(item.createdAt)}</small>{editing?.id === item.id ? <form onSubmit={save}><label>کپشن<input value={editing.caption} maxLength={120} disabled={!!busy} onChange={event => setEditing({ ...editing, caption: event.target.value })}/></label><div className="reflection-admin-actions"><button disabled={!!busy} type="submit">ذخیره</button><button disabled={!!busy} type="button" onClick={() => setEditing(null)}>انصراف</button></div></form> : <><p>{item.caption || 'بدون کپشن'}</p><div className="reflection-admin-actions"><button disabled={!!busy} onClick={() => setEditing({ id: item.id, caption: item.caption })}>ویرایش کپشن</button><button className="reflection-delete" disabled={!!busy} onClick={() => remove(item)}>حذف</button></div></>}</article>)}</div></section>
}
