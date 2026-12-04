import type { Metadata } from 'next'
import { CafeMenu } from '@/components/CafeMenu'
export const metadata: Metadata = { title: 'منوی دیجیتال', description: 'منوی دیجیتال کافه کتاب برداشت در ساری', alternates: { canonical: 'https://www.bardashtt.com/cafe/menu' } }
export default function MenuPage(){return <main className="page menu-page"><CafeMenu /></main>}