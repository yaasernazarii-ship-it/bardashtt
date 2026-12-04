import type { Metadata } from 'next'
import { MemoryWall } from '@/components/MemoryWall'
import { Reflections } from '@/components/Reflections'
import { memories } from '@/lib/memories'
import { getReflections } from '@/lib/reflections'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'کتاب و فرهنگ', description: 'برداشت خوانندگان کافه کتاب برداشت؛ جمله‌های ماندگار و نگاه‌های تازه به کتاب‌ها.', alternates: { canonical: 'https://www.bardashtt.com/cafe/culture' } }

export default async function CulturePage() {
  return <main className="culture-page"><MemoryWall initial={(await memories.list()).slice(0, 24)}/><div className="page culture-reflections"><p className="eyebrow">کتاب و فرهنگ</p><Reflections initialItems={await getReflections()}/></div></main>
}
