'use client'

import { useState } from 'react'
import { validProductCategory } from '@/lib/data'

export function ProductCategorySelect({ value, options, onChange, label = 'دسته‌بندی' }: { value: string; options: string[]; onChange: (value: string) => void; label?: string }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  function add() {
    if (!validProductCategory(name)) { setError('نام دسته را بین ۱ تا ۸۰ کاراکتر بنویسید؛ «همه» قابل استفاده نیست.'); return }
    onChange(name.trim())
    setName(''); setError(''); setAdding(false)
  }

  return <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
    <label>{label}<select value={adding ? '' : value} onChange={event => {
      if (event.target.value === '') { setAdding(true); setError('') }
      else { onChange(event.target.value); setAdding(false); setError('') }
    }}>{options.map(item => <option key={item} value={item}>{item}</option>)}<option value="">＋ افزودن دسته جدید</option></select></label>
    {adding && <div style={{ display: 'grid', gap: 8 }}>
      <label>نام دسته جدید<input autoFocus maxLength={80} value={name} placeholder="مثلاً صبحانه یا اسموتی" onChange={event => { setName(event.target.value); setError('') }} onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); add() }
        if (event.key === 'Escape') { event.preventDefault(); setAdding(false); setError('') }
      }}/></label>
      <button type="button" className="save" onClick={add}>افزودن و انتخاب دسته</button>
      <button type="button" onClick={() => { setAdding(false); setError('') }}>انصراف</button>
      <small>با ذخیرهٔ محصول، دستهٔ آن هم ذخیره می‌شود.</small>
      {error && <small role="alert">{error}</small>}
    </div>}
  </div>
}
