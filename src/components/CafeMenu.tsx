'use client'

import dynamic from 'next/dynamic'
import { useRef, useState, type MouseEvent } from 'react'
import { DigitalMenu } from '@/components/DigitalMenu'
import { CustomerClub } from '@/components/CustomerClub'

const ReflectionComposer = dynamic(() => import('@/components/ReflectionComposer').then(module => module.ReflectionComposer), { ssr: false, loading: () => <p className="menu-composer-loading" role="status">فرم برداشتت آماده می‌شود…</p> })

export function CafeMenu() {
  const trigger = useRef<HTMLButtonElement | null>(null)
  const [composerLoaded, setComposerLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [published, setPublished] = useState(false)

  function compose(event: MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget
    setComposerLoaded(true); setOpen(true)
  }

  return <div className="menu-culture-content">
    <CustomerClub/>
    <DigitalMenu/>
    <section className="menu-culture-card" aria-labelledby="menu-culture-title"><h2 id="menu-culture-title">تا سفارشت می‌رسد، یک برداشت بنویس</h2><p>دیوار برداشت‌ها منتظر توست؛ شاید جمله‌ات نقطهٔ شروع گفت‌وگوی بعدی باشد.</p><div className="menu-culture-actions"><button type="button" className="menu-culture-primary" aria-haspopup="dialog" onClick={compose}>برداشت من</button><a className="menu-culture-secondary" href="/cafe/culture">دیدن دیوار برداشت‌ها</a></div><p className="reflection-success" role="status">{published ? 'ممنون که برداشتت را با ما به اشتراک گذاشتی؛ روی دیوار برداشت‌ها منتظر توست.' : ''}</p></section>
    {composerLoaded && <ReflectionComposer open={open} returnFocus={trigger.current} onClose={() => setOpen(false)} onPublished={() => setPublished(true)}/>}
  </div>
}
