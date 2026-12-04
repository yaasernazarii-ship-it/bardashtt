'use client'

import { useEffect, useId, useRef } from 'react'
import type { ReflectionInput } from '@/lib/reflection-input'

export const emptyReflection: ReflectionInput = { book: '', author: '', excerpt: '', interpretation: '', fullName: '' }
export type ReflectionErrors = Partial<Record<keyof ReflectionInput, string>>

export function ReflectionFields({ value, onChange, errors = {} }: { value: ReflectionInput; onChange: (value: ReflectionInput) => void; errors?: ReflectionErrors }) {
  const prefix = useId()
  const excerpt = useRef<HTMLTextAreaElement>(null)
  const interpretation = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    function resize() {
      for (const field of [excerpt.current, interpretation.current]) {
        if (!field) continue
        field.style.height = 'auto'
        field.style.height = `${field.scrollHeight}px`
      }
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [value.excerpt, value.interpretation])

  function fieldError(key: keyof ReflectionInput) {
    return errors[key] ? <small className="reflection-field-error" id={`${prefix}-${key}-error`}>{errors[key]}</small> : null
  }

  const required = <span className="reflection-required" aria-hidden="true">*</span>
  return <div className="reflection-fields">
    <label htmlFor={`${prefix}-book`}>نام کتاب {required}<input id={`${prefix}-book`} name="book" required maxLength={200} aria-invalid={!!errors.book} aria-describedby={errors.book ? `${prefix}-book-error` : undefined} value={value.book} onChange={event => onChange({ ...value, book: event.target.value })}/>{fieldError('book')}</label>
    <label htmlFor={`${prefix}-author`}>نویسنده {required}<input id={`${prefix}-author`} name="author" required maxLength={200} aria-invalid={!!errors.author} aria-describedby={errors.author ? `${prefix}-author-error` : undefined} value={value.author} onChange={event => onChange({ ...value, author: event.target.value })}/>{fieldError('author')}</label>
    <label className="reflection-wide" htmlFor={`${prefix}-excerpt`}>بخشی که دوستش داشتم {required}<span className="reflection-textarea-wrap"><textarea ref={excerpt} id={`${prefix}-excerpt`} name="excerpt" required maxLength={400} rows={3} aria-invalid={!!errors.excerpt} aria-describedby={`${prefix}-excerpt-count${errors.excerpt ? ` ${prefix}-excerpt-error` : ''}`} value={value.excerpt} onChange={event => onChange({ ...value, excerpt: event.target.value })}/><small className="reflection-counter" id={`${prefix}-excerpt-count`}>{value.excerpt.length.toLocaleString('fa-IR')} / ۴۰۰</small></span>{fieldError('excerpt')}</label>
    <label className="reflection-wide" htmlFor={`${prefix}-interpretation`}>برداشت من {required}<span className="reflection-textarea-wrap"><textarea ref={interpretation} id={`${prefix}-interpretation`} name="interpretation" required maxLength={600} rows={4} aria-invalid={!!errors.interpretation} aria-describedby={`${prefix}-interpretation-count${errors.interpretation ? ` ${prefix}-interpretation-error` : ''}`} value={value.interpretation} onChange={event => onChange({ ...value, interpretation: event.target.value })}/><small className="reflection-counter" id={`${prefix}-interpretation-count`}>{value.interpretation.length.toLocaleString('fa-IR')} / ۶۰۰</small></span>{fieldError('interpretation')}</label>
    <label className="reflection-wide" htmlFor={`${prefix}-name`}>اسم و فامیل خود فرد <span className="reflection-optional">اختیاری</span><input id={`${prefix}-name`} name="fullName" autoComplete="name" maxLength={120} aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? `${prefix}-fullName-error` : undefined} value={value.fullName} onChange={event => onChange({ ...value, fullName: event.target.value })}/>{fieldError('fullName')}</label>
  </div>
}
