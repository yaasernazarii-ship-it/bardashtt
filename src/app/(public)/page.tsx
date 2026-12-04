import Image from 'next/image'
import Link from 'next/link'
import { ArrowDownLeft, ArrowLeft } from 'lucide-react'
import { getContent } from '@/lib/store'
import { withCafeBase } from '@/lib/cafe-path'

import type { Metadata } from 'next'

export const metadata: Metadata = {
  alternates: { canonical: 'https://www.bardashtt.com/cafe' },
}

export const dynamic = 'force-dynamic'

const destinations = [
  { number: '۰۱', title: 'منوی کافه', text: 'منوی دیجیتال و اقلام موجود', href: '/menu' },
  { number: '۰۲', title: 'فضای برداشت', text: 'کتاب، گفتگو و قرارهای آرام', href: '/about' },
  { number: '۰۳', title: 'مسیریابی', text: 'لوکیشن کافه در بلد', href: 'https://balad.ir/p/13NKR5V00KB4NJ' },
]

export default async function HomePage() {
  const content = await getContent()
  const home = content.home
  return <main className="atelier-home">
    <section className="atelier-hero" aria-labelledby="hero-title">
      <div className="atelier-hero-copy">
        <p className="atelier-overline">کافه‌کتاب برداشت · ساری</p>
        <h1 id="hero-title" style={home ? { fontFamily: home.font, fontSize: `${home.size}px` } : undefined}>{home?.title || <>یک قرارِ خوب<br/><em>برای امروز.</em></>}</h1>
        <p>{home?.body || 'برداشت، جایی میان عطر قهوه، کتاب‌های باز و گفت‌وگوهایی است که دوست دارید طول بکشند.'}</p>
        <div className="atelier-actions"><Link href="/menu" className="atelier-button">ورود به منو <ArrowDownLeft className="ui-icon" aria-hidden="true" focusable="false" /></Link><Link href="/about" className="atelier-text-link">درباره برداشت</Link></div>
        <div className="atelier-signature"><span>کافه‌کتاب</span><b>برداشت</b></div>
      </div>
      <div className="atelier-hero-photo"><Image src={withCafeBase(home?.image || '/images/bardasht-space.webp')} alt="فضای کافه کتاب برداشت" fill priority sizes="(max-width: 800px) 100vw, 56vw"/><div className="atelier-photo-caption"><span>ساری</span><span>برداشت</span></div></div>
    </section>

    <nav className="atelier-destinations" aria-label="دسترسی سریع">{destinations.map((item) => <Link href={item.href} key={item.number}><span>{item.number}</span><div><b>{item.title}</b><small>{item.text}</small></div><ArrowLeft className="ui-icon destination-arrow" aria-hidden="true" focusable="false" /></Link>)}</nav>

    <section className="atelier-manifesto" aria-labelledby="manifesto-title"><p className="atelier-overline">بیش از یک کافه</p><h2 id="manifesto-title">برای خواندن یک فصل دیگر،<br/>برای یک فنجان دیگر،<br/><em>برای کمی بیشتر ماندن.</em></h2><p className="atelier-body">در برداشت، هر میز دعوتی‌ست به آرام‌تر دیدن روز. فضایی برای کتاب، دوستی و مکثی که ارزشش را دارد.</p></section>

    <section className="atelier-menu" aria-labelledby="menu-title"><div className="atelier-menu-photo"><Image src={withCafeBase("/images/bardasht-space.webp")} alt="فضای گرم کافه برداشت" fill sizes="(max-width: 800px) 100vw, 50vw"/></div><div className="atelier-menu-copy"><p className="atelier-overline">منوی دیجیتال</p><h2 id="menu-title">انتخابِ شما،<br/>پیش از رسیدن.</h2><p>منوی کافه را ببینید و وضعیت اقلام را در همان لحظه بررسی کنید.</p><Link href="/menu" className="atelier-button light">ورود به منو <ArrowDownLeft className="ui-icon" aria-hidden="true" focusable="false" /></Link></div></section>

    <section className="atelier-story" aria-labelledby="story-title"><div className="atelier-story-heading"><p className="atelier-overline">برداشت از نزدیک</p><h2 id="story-title">قهوه، کتاب<br/>و نورِ عصر.</h2><Link href="/about" className="atelier-text-link">داستان برداشت</Link></div><div className="atelier-story-image"><Image src={withCafeBase("/images/bardasht-logo.jpeg")} alt="نشان کافه کتاب برداشت" width={180} height={180}/><span>COFFEE · BOOKS · CONVERSATION</span></div><p className="atelier-body">فضای برداشت برای قرارهای کوتاه ساخته نشده؛ اینجا می‌توانید بنشینید، بخوانید و چند دقیقه بیشتر از روزتان را برای خودتان نگه دارید.</p></section>

    <section className="atelier-visit" aria-labelledby="visit-title"><div><p className="atelier-overline">مراجعه به برداشت</p><h2 id="visit-title">راهِ یک عصر خوب<br/>از اینجا می‌گذرد.</h2></div><div><p>ساری، بلوار طالقانی<br/>روبروی شهابی، طالقانی ۱۰</p><a href="https://balad.ir/p/13NKR5V00KB4NJ" className="atelier-button">مسیریابی در بلد <ArrowDownLeft className="ui-icon" aria-hidden="true" focusable="false" /></a></div></section>
  </main>
}
