import Image from 'next/image'
import Link from 'next/link'
import { ArrowDownLeft } from 'lucide-react'
import { withCafeBase } from '@/lib/cafe-path'

const navigation = [
  { href: '/', label: 'خانه' },
  { href: '/menu', label: 'منوی کافه' },
  { href: '/culture', label: 'کتاب و فرهنگ' },
  { href: '/about', label: 'دنیای برداشت' },
]

export function PublicHeader() {
  return <header className="cinematic-header">
    <Link href="/cafe" className="cinematic-brand" aria-label="صفحه اصلی کافه کتاب برداشت">
      <Image src={withCafeBase("/images/bardasht-logo.jpeg")} width={46} height={46} alt="لوگوی کافه کتاب برداشت" priority />
      <span>برداشت</span>
    </Link>
    <nav aria-label="ناوبری اصلی">
      {navigation.map(item => <Link href={item.href} key={item.href}>{item.label}</Link>)}
    </nav>
    <div className="header-actions">
      <a href="https://balad.ir/p/13NKR5V00KB4NJ" className="direction-link">مسیریابی <ArrowDownLeft className="ui-icon" aria-hidden="true" focusable="false" /></a>
    </div>
  </header>
}
