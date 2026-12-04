'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { DiscountSchedule } from '@/lib/store'
import { tehranJalaliDate } from '@/lib/discounts'

export default function DiscountsPage() {
  const [discounts, setDiscounts] = useState<DiscountSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [today, setToday] = useState('')
  const pending = useRef(false)

  useEffect(() => {
    setToday(tehranJalaliDate())
    fetch('/cafe/api/admin/discounts', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('دریافت تخفیف‌ها انجام نشد؛ از ورود به مدیریت مطمئن شوید.')
      setDiscounts(await response.json())
    }).catch(error => setError(error.message)).finally(() => setLoading(false))
  }, [])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    pending.current = true; setSaving(true); setError(''); setMessage('')
    try {
      const response = await fetch('/cafe/api/admin/discounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(data)) })
      const result = await response.json()
      if (!response.ok) { setError(result.error || 'ثبت تخفیف انجام نشد.'); return }
      setDiscounts(result); form.reset(); setMessage('بازهٔ تخفیف ثبت شد.')
    } catch { setError('ارتباط برقرار نشد؛ دوباره تلاش کنید.') }
    finally { pending.current = false; setSaving(false) }
  }

  async function remove(discount: DiscountSchedule) {
    if (pending.current || !window.confirm(`تخفیف «${discount.title}» حذف شود؟`)) return
    pending.current = true; setSaving(true); setError(''); setMessage('')
    try {
      const response = await fetch(`/cafe/api/admin/discounts?id=${encodeURIComponent(discount.id)}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) { setError(result.error || 'حذف تخفیف انجام نشد.'); return }
      setDiscounts(result); setMessage('تخفیف حذف شد.')
    } catch { setError('ارتباط برقرار نشد؛ دوباره تلاش کنید.') }
    finally { pending.current = false; setSaving(false) }
  }

  const persian = (value: string) => value.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
  return <section className="admin-page discount-admin">
    <p className="eyebrow">تخفیف سراسری منو</p><h1>تقویم تخفیف‌ها</h1>
    <p className="admin-copy">تخفیف در تمام روزهای بازه، از ساعت ۰۰:۰۰ شروع تا پایان روز آخر به وقت ایران، خودکار روی همهٔ محصولات منو نمایش داده می‌شود. در بازه‌های هم‌زمان، فقط بیشترین درصد اعمال می‌شود.</p>
    <form className="admin-panel form discount-form" onSubmit={create} aria-busy={saving}>
      <h2>ثبت بازهٔ جدید</h2>
      <fieldset disabled={saving || loading}>
        <label>عنوان تخفیف<input name="title" required maxLength={100} placeholder="مثلاً تخفیف آخر هفته"/></label>
        <div className="discount-date-fields">
          <label>از تاریخ شمسی<input name="startDate" required dir="ltr" inputMode="text" maxLength={10} placeholder="۱۴۰۵/۰۸/۰۱" aria-describedby="discount-date-help"/></label>
          <label>تا تاریخ شمسی<input name="endDate" required dir="ltr" inputMode="text" maxLength={10} placeholder="۱۴۰۵/۰۸/۰۳" aria-describedby="discount-date-help"/></label>
          <label>درصد تخفیف<input name="percent" required inputMode="numeric" maxLength={3} placeholder="۱۰"/></label>
        </div>
        <p id="discount-date-help" className="admin-copy">قالب تاریخ: سال/ماه/روز؛ ارقام فارسی و انگلیسی پذیرفته می‌شوند. درصد: ۱ تا ۱۰۰. برای تخفیف یک‌روزه، هر دو تاریخ را یکسان وارد کنید.</p>
        <button className="save" type="submit">{saving ? 'در حال ذخیره…' : 'ثبت تخفیف'}</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}<p className="saved" role="status">{message}</p>
    {loading ? <p role="status">در حال دریافت تخفیف‌ها…</p> : <section className="admin-panel" aria-labelledby="discount-list-title">
      <h2 id="discount-list-title">بازه‌های ثبت‌شده</h2>
      {!discounts.length ? <p>هنوز تخفیفی ثبت نشده است.</p> : <ul className="discount-list">{discounts.map(discount => <li key={discount.id}>
        <div><strong>{discount.title}</strong><span>{discount.percent.toLocaleString('fa-IR')}٪ تخفیف · {persian(discount.startDate)} تا {persian(discount.endDate)}</span><small>{!today ? '' : discount.endDate < today ? 'پایان‌یافته' : discount.startDate > today ? 'زمان‌بندی‌شده' : 'در بازهٔ اجرا'}</small></div>
        <button type="button" className="toggle" disabled={saving} onClick={() => remove(discount)} aria-label={`حذف ${discount.title}`}>حذف</button>
      </li>)}</ul>}
    </section>}
  </section>
}
