'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { emptyReflection, ReflectionFields, type ReflectionErrors } from '@/components/ReflectionFields'
import type { Reflection } from '@/lib/reflection-input'

export function ReflectionComposer({ open, returnFocus, onClose, onPublished }: { open: boolean; returnFocus: HTMLElement | null; onClose: () => void; onPublished: (item: Reflection) => void }) {
  const [form, setForm] = useState(emptyReflection)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<ReflectionErrors>({})
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!open || !dialog.current) return
    setError('')
    const element = dialog.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    function resize() {
      const viewport = window.visualViewport
      element.style.setProperty('--reflection-viewport-height', `${viewport?.height ?? window.innerHeight}px`)
      element.style.setProperty('--reflection-viewport-top', `${viewport?.offsetTop ?? 0}px`)
    }
    resize()
    window.visualViewport?.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('scroll', resize)
    window.addEventListener('resize', resize)
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
      window.visualViewport?.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('scroll', resize)
      window.removeEventListener('resize', resize)
      returnFocus?.focus({ preventScroll: true })
    }
  }, [open, returnFocus])

  function validate() {
    const errors: ReflectionErrors = {}
    if (!form.book.trim()) errors.book = 'نام کتاب را بنویس.'
    if (!form.author.trim()) errors.author = 'نام نویسنده را بنویس.'
    if (!form.excerpt.trim()) errors.excerpt = 'بخشی از کتاب را بنویس.'
    if (!form.interpretation.trim()) errors.interpretation = 'برداشتت را بنویس.'
    if (form.excerpt.length > 400) errors.excerpt = 'حداکثر ۴۰۰ کاراکتر.'
    if (form.interpretation.length > 600) errors.interpretation = 'حداکثر ۶۰۰ کاراکتر.'
    setFieldErrors(errors)
    if (Object.keys(errors).length) {
      requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return false
    }
    return true
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !validate()) return
    setSaving(true); setError('')
    try {
      const response = await fetch('/cafe/api/reflections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'ثبت برداشت انجام نشد.')
      setForm(emptyReflection); setFieldErrors({}); onPublished(data); onClose()
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد؛ دوباره تلاش کنید.') }
    finally { setSaving(false) }
  }

  if (!open) return null
  return <dialog ref={dialog} className="reflection-dialog" aria-labelledby="reflection-dialog-title" aria-describedby="reflection-dialog-help" onCancel={event => { event.preventDefault(); if (!saving) onClose() }} onClick={event => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <div className="reflection-dialog-panel"><header className="reflection-dialog-heading"><div><h2 id="reflection-dialog-title">برداشت من</h2><p id="reflection-dialog-help">یک جمله از کتابی که دوستش داری، و برداشتت.</p></div><button type="button" className="reflection-dialog-close" autoFocus disabled={saving} aria-label="بستن فرم" onClick={onClose}><X size={22} aria-hidden="true"/></button></header>
    <form className="reflection-modal-form" noValidate onSubmit={submit} aria-busy={saving}><div className="reflection-form-scroll"><ReflectionFields value={form} errors={fieldErrors} onChange={value => { setForm(value); setFieldErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => value[key as keyof typeof value] === form[key as keyof typeof form]))) }}/>{error && <p className="reflection-error" role="alert">{error}</p>}</div><footer className="reflection-form-footer"><button className="reflection-primary" disabled={saving}>{saving ? 'در حال ثبت…' : 'ثبت برداشت'}</button></footer></form></div>
  </dialog>
}
