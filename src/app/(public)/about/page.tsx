import type { Metadata } from 'next'
import { AboutWorld } from '@/components/AboutWorld'
import { getContent } from '@/lib/store'
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'دنیای برداشت', description: 'داستان کافه کتاب برداشت در ساری', alternates: { canonical: 'https://www.bardashtt.com/cafe/about' } }
export default async function AboutPage(){const content = await getContent(); const images = Object.fromEntries(['aboutcafe', 'aboutmafia', 'abouthouse'].map(key => [key, content[key]?.image || ''])); return <><main className="page prose"><p className="eyebrow">از یک علاقهٔ مشترک</p><h1>خانهٔ برداشت؛ جایی میان کتاب و قهوه.</h1><p>برداشت با یک ایدهٔ ساده شروع شد: داشتن پناهی کوچک برای آدم‌هایی که از شتاب شهر خسته‌اند و هنوز برای یک فنجان خوب، یک صفحهٔ خوب و یک گفت‌وگوی خوب وقت می‌گذارند.</p><p>ما قهوه را با دقت دم می‌کنیم، کتاب‌ها را با وسواس انتخاب می‌کنیم و تلاش می‌کنیم هر میزی، دعوتی برای ماندن باشد.</p></main><AboutWorld images={images}/></>}