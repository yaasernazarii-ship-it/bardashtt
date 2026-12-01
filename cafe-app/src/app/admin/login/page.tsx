'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function AdminLoginPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    const response = await fetch('/cafe/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
    setLoading(false)
    if (!response.ok) return setError((await response.json()).error)
    router.push('/admin/dashboard')
  }

  return <main className="admin-login"><form onSubmit={submit}><p>کافه‌کتاب برداشت</p><h1>ورود مدیریت</h1><label>رمز عبور مدیر<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required /></label>{error && <small>{error}</small>}<button disabled={loading}>{loading ? 'در حال ورود…' : 'ورود به پنل'}</button></form></main>
}
