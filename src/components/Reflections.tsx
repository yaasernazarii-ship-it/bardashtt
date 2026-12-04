'use client'

import { useRef, useState } from 'react'
import { Heart } from 'lucide-react'
import { ReflectionComposer } from '@/components/ReflectionComposer'
import type { Reflection } from '@/lib/reflection-input'

export function Reflections({ initialItems }: { initialItems: Reflection[] }) {
  const [items, setItems] = useState(() => [...initialItems].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)))
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [newId, setNewId] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)

  async function like(id: string) {
    try {
      const response = await fetch(`/cafe/api/reflections/${id}/like`, { method: 'POST' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'لایک ثبت نشد.')
      setItems(current => current.map(item => item.id === id ? { ...item, likes: Math.max(item.likes, data.likes) } : item))
    } catch (error) { setError(error instanceof Error ? error.message : 'لایک ثبت نشد؛ دوباره تلاش کنید.') }
  }

  return <section className="reflections-section" aria-labelledby="reflections-title">
    <div className="reflections-intro"><p className="eyebrow">از کتاب تا نگاه شما</p><h1 id="reflections-title">برداشت من</h1><p>یک جمله که در خاطرتان مانده، یک نگاه تازه؛ سهم شما از کتابی که خوانده‌اید.</p></div>
    <button ref={trigger} type="button" className="reflection-primary reflection-compose" aria-haspopup="dialog" onClick={() => { setError(''); setOpen(true) }}>برداشتت را بنویس</button>
    <ReflectionComposer open={open} returnFocus={trigger.current} onClose={() => setOpen(false)} onPublished={item => { setItems(current => [item, ...current]); setNewId(item.id); setMessage('ممنون که برداشتت را با ما به اشتراک گذاشتی.') }}/>
    <p className="reflection-success" role="status">{message}</p>{!open && <p className="reflection-error" role="alert">{error}</p>}
    <div className="reflection-grid">{items.map(item => <article className={`reflection-card${item.id === newId ? ' reflection-card-new' : ''}`} onAnimationEnd={() => { if (item.id === newId) setNewId('') }} key={item.id}><header><h2>{item.book}</h2><p>نویسنده: {item.author}</p></header><h3>بخشی که دوستش داشتم</h3><blockquote>{item.excerpt}</blockquote><h3>برداشت من</h3><p className="reflection-text">{item.interpretation}</p><footer><div>{item.fullName && <span>{item.fullName}</span>}<time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric' })}</time></div><button type="button" className="reflection-like" aria-label={`لایک برداشت کتاب ${item.book}؛ ${item.likes.toLocaleString('fa-IR')} لایک`} onClick={() => like(item.id)}><Heart size={21} aria-hidden="true"/><span>{item.likes.toLocaleString('fa-IR')}</span></button></footer></article>)}</div>
    {!items.length && <p className="reflection-empty">هنوز برداشتی ثبت نشده؛ اولین نفر باشید.</p>}
  </section>
}
