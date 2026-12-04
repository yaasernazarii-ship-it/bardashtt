'use client'

import { useEffect, useState } from 'react'
import type { ClubMember } from '@/lib/customer-club'

export default function CustomerClubPage() {
  const [members, setMembers] = useState<ClubMember[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    fetch('/cafe/api/admin/customer-club', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('دریافت اعضا انجام نشد؛ از ورود به حساب مدیریت مطمئن شوید.')
      setMembers(await response.json())
    }).catch(error => setError(error.message)).finally(() => setLoading(false))
  }, [])
  return <section className="admin-page"><p className="eyebrow">اعضای کافه</p><h1>باشگاه مشتریان</h1><p>فهرست شماره‌های ثبت‌شده برای اطلاع‌رسانی تخفیف‌ها و تماس جهت هماهنگی شب‌های مافیا؛ ارسال پیامک هنوز متصل نیست.</p><a className="menu-culture-secondary" href="/cafe/api/admin/customer-club?format=csv">دانلود فهرست CSV</a>{error && <p role="alert">{error}</p>}{loading ? <p role="status">در حال دریافت اعضا…</p> : !error && <><p>{members.length.toLocaleString('fa-IR')} عضو</p>{members.length ? <div className="club-members-table"><table><thead><tr><th>نام و نام خانوادگی</th><th>شماره موبایل</th><th>تاریخ عضویت</th><th>تماس شب‌های مافیا</th></tr></thead><tbody>{members.map(member => <tr key={member.id}><td>{member.fullName}</td><td dir="ltr">{member.phone}</td><td>{new Date(member.createdAt).toLocaleDateString('fa-IR')}</td><td>{member.mafiaInterest ? 'درخواست تماس' : '—'}</td></tr>)}</tbody></table></div> : <p>هنوز عضوی ثبت نشده است.</p>}</>}</section>
}
