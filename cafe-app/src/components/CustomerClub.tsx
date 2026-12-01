'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

export function CustomerClub() {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const [mafia, setMafia] = useState(false)

  useEffect(() => {
    function openMafia() {
      if (window.location.hash !== '#mafia-club') return
      setMafia(true); setOpen(true)
    }
    openMafia()
    window.addEventListener('hashchange', openMafia)
    return () => window.removeEventListener('hashchange', openMafia)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    pending.current = true
    setSaving(true); setError(''); setMessage('')
    try {
      const response = await fetch('/cafe/api/customer-club', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName: data.get('fullName'), phone: data.get('phone'), mafiaInterest: mafia }) })
      const result = await response.json()
      if (!response.ok) { setError(result.error || 'ثبت عضویت انجام نشد.'); return }
      form.reset()
      setMessage(mafia ? 'درخواست شما ثبت شد؛ برای هماهنگی شب‌های مافیا با شما تماس می‌گیریم.' : 'عضویت شما با موفقیت ثبت شد.')
    } catch { setError('ارتباط برقرار نشد؛ دوباره تلاش کنید.') }
    finally { pending.current = false; setSaving(false) }
  }

  return <section id="mafia-club" style={{ scrollMarginTop: 110 }} className={`customer-club${open ? ' customer-club-open' : ''}`} aria-label="باشگاه مشتریان">
    <button type="button" className="customer-club-toggle" aria-expanded={open} aria-controls="customer-club-panel" onClick={() => setOpen(value => !value)}>باشگاه مشتریان</button>
    {open && <div id="customer-club-panel" className="customer-club-panel">
      <div className="customer-club-copy"><h2 id="customer-club-title">باشگاه مشتریان</h2><p id="customer-club-description">{mafia ? 'نام و شماره موبایل خود را ثبت کنید تا برای هماهنگی شب‌های مافیا با شما تماس بگیریم.' : 'با عضویت، از تخفیف‌ها و پیشنهادهای ویژهٔ کافه باخبر شوید.'}</p></div>
      <form id="customer-club-form" onSubmit={submit} aria-describedby="customer-club-description" aria-busy={saving}>
        <fieldset disabled={saving}><div className="customer-club-fields">
          <label htmlFor="club-full-name">نام و نام خانوادگی<input id="club-full-name" name="fullName" autoComplete="name" required minLength={3} maxLength={100} placeholder="نام و نام خانوادگی شما"/></label>
          <label htmlFor="club-phone">شماره موبایل<input id="club-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" dir="ltr" required maxLength={20} pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}" placeholder="09xxxxxxxxx" title="شماره موبایل ۱۱ رقمی با ۰۹ شروع می‌شود"/></label>
          <button type="submit">{saving ? 'در حال ثبت…' : mafia ? 'ثبت درخواست تماس' : 'عضویت'}</button>
        </div></fieldset>
        {error && <p className="customer-club-error" role="alert">{error}</p>}
        <p className="customer-club-success" role="status">{message}</p>
      </form>
    </div>}
  </section>
}
