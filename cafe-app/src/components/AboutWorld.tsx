'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { withCafeBase } from '@/lib/cafe-path'

const chapters = [
  {
    id: 'abouthouse', chip: 'کلاس بازیگری', label: 'کلاس بازیگری',
    paragraphs: [
      'با این خیال آمده بود که قرار است بازیگری یاد بگیرد؛ چند دیالوگ حفظ کند، جلوی دوربین بایستد و نقش آدم دیگری را بازی کند. اما اولین چیزی که در کلاس از او خواستند، بازی کردن نبود؛ قرار بود برای چند لحظه، خودش را بدون نقش‌های همیشگی‌اش ببیند.',
      'آدمی که همیشه سکوت می‌کرد، باید حرف می‌زد. کسی که از دیده شدن می‌ترسید، باید نگاه‌ها را تاب می‌آورد. و کسی که فکر می‌کرد خودش را خوب می‌شناسد، تازه فهمید چقدر چیز برای کشف کردن دارد.',
      'شاید بازیگری از همین‌جا شروع شود؛ از لحظه‌ای که می‌فهمی برای پیدا کردن خودت، گاهی باید جای دیگری بایستی.',
    ],
    closing: 'خانه برداشت؛ جایی برای تجربه کردن نقش‌هایی که شاید چیزی از خودت را به تو نشان دهند.',
    button: 'آشنایی با دوره‌ها ‹', href: 'https://bardashtt.com/courses',
  },
  {
    id: 'aboutcafe', chip: 'کافه کتاب', label: 'کافه کتاب',
    paragraphs: [
      'قرار بود فقط یک قهوه بخورد و برود. روز شلوغی داشت و ذهنش پر از کارهای نیمه‌تمام بود. اما چشمش به کتابی افتاد که روی میز جا مانده بود. آن را باز کرد؛ فقط برای خواندن یک صفحه.',
      'یک صفحه شد دو صفحه، دو صفحه شد یک فنجان قهوه دیگر. بیرون، شهر همچنان عجله داشت، اما اینجا انگار کسی برای رسیدن به مقصد مسابقه نمی‌داد. صدای ورق خوردن کتابی از گوشه‌ای می‌آمد و گفت‌وگوی آرام دو نفر، میان بوی قهوه گم می‌شد.',
      'وقتی بالاخره کتاب را بست، هنوز داستانش تمام نشده بود؛ فقط برای اولین بار بعد از مدت‌ها، دلش نمی‌خواست عجله کند.',
    ],
    closing: 'کافه کتاب برداشت؛ برای روزهایی که دلت می‌خواهد کمی از هیاهوی جهان فاصله بگیری و در دنیای دیگری بمانی.',
    button: 'منوی کافه ‹', href: '/menu',
  },
  {
    id: 'aboutmafia', chip: 'مافیا', label: 'بازی مافیا',
    paragraphs: [
      'بازی هنوز شروع نشده بود که اولین نفر گفت: «من به همه اعتماد دارم.»',
      'چند دقیقه بعد، همان آدم به همه مشکوک شده بود.',
      'دایره‌ای از آدم‌ها شکل گرفته بود؛ هرکدام با روایتی متفاوت، نگاهی حساب‌شده و دلیلی برای متهم کردن دیگری. یکی بیش از حد حرف می‌زد، دیگری بیش از حد ساکت بود. هرکس سعی می‌کرد حقیقت را پیدا کند، اما شاید خودش بخشی از معمایی بود که دیگران به دنبالش می‌گشتند.',
      'در بازی مافیا، گاهی یک جمله مسیر همه‌چیز را عوض می‌کند و گاهی یک سکوت، از هزار اعتراف بلندتر است. اینجا فقط قرار نیست برنده شوی؛ باید یاد بگیری چه زمانی حرف بزنی، چه زمانی گوش بدهی و چه زمانی به چیزی که می‌بینی شک کنی.',
    ],
    closing: 'بازی مافیا در خانه برداشت؛ جایی که هر دور، داستان تازه‌ای دارد و هیچ‌کس تا لحظه آخر از پایان ماجرا مطمئن نیست.',
    button: 'شرکت در شب‌های مافیا ‹', href: '/menu#mafia-club',
  },
]

export function AboutWorld({ images }: { images: Record<string, string> }) {
  const root = useRef<HTMLElement>(null)
  const [active, setActive] = useState(chapters[0].id)

  useEffect(() => {
    const sections = Array.from(root.current!.querySelectorAll<HTMLElement>('.world-chapter'))
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const reveal = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('world-visible'); reveal.unobserve(entry.target) }
      })
    }, { threshold: 0.08 })
    if (!reduced) sections.forEach(section => { section.classList.add('world-reveal'); reveal.observe(section) })

    let frame = 0
    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const line = window.innerHeight * 0.4
        let current = sections[0].id
        sections.forEach(section => { if (section.getBoundingClientRect().top <= line) current = section.id })
        setActive(current)
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      reveal.disconnect(); cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update); window.removeEventListener('resize', update)
    }
  }, [])

  return <section className="about-world" ref={root} aria-labelledby="world-title">
    <header className="world-heading"><h2 id="world-title">دنیای برداشت</h2><p>جایی برای دیدن، جایی برای ماندن</p></header>
    <nav className="world-shortcuts" aria-label="فصل‌های دنیای برداشت">{chapters.map(chapter => <a key={chapter.id} href={`#${chapter.id}`} aria-current={active === chapter.id ? 'location' : undefined} onClick={event => {
      event.preventDefault()
      document.getElementById(chapter.id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    }}>{chapter.chip}</a>)}</nav>
    <div className="world-chapters">{chapters.map(chapter => <article className="world-chapter" id={chapter.id} key={chapter.id} aria-labelledby={`${chapter.id}-title`}>
      <div className="world-photo">{images[chapter.id] ? <img src={withCafeBase(images[chapter.id])} alt={chapter.label} width={960} height={1120} loading="lazy" decoding="async"/> : <div className="world-photo-placeholder" role="img" aria-label={`جای عکس ${chapter.label}`}/>}</div>
      <div className="world-story"><h3 className="world-label" id={`${chapter.id}-title`}>{chapter.label}</h3>{chapter.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}<p className="world-closing">{chapter.closing}</p><Link className="world-soft-link" href={chapter.href}>{chapter.button}</Link></div>
    </article>)}</div>
    <aside className="world-invitation" aria-labelledby="world-invitation-title"><h2 id="world-invitation-title">بعد از خواندن، بخشی از این دنیا شو</h2><p>برداشتت از یک کتاب را بنویس یا عکسی به یادگار روی دیوار بگذار.</p><div><Link href="/cafe/culture" className="world-filled-link">کتاب و فرهنگ</Link><Link href="/cafe/culture#memory-wall" className="world-soft-link">دیوار خاطرات</Link></div></aside>
  </section>
}
