import type { Metadata } from 'next'
import { PwaInstaller } from '@/components/PwaInstaller'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.bardashtt.com/cafe'),
  title: { default: 'کافه کتاب برداشت | ساری', template: '%s | کافه کتاب برداشت' },
  description: 'کافه کتاب برداشت؛ قهوه، کتاب و رویدادهای فرهنگی در ساری.',
  manifest: '/manifest.webmanifest',
  robots: { index: true, follow: true },
  verification: { google: '4qp_r5QuAGfAQ6r0JqWS7a0S9x0kZdit8JBZEjGH9ec' },
  openGraph: { type: 'website', locale: 'fa_IR', title: 'کافه کتاب برداشت', description: 'خانه‌ای برای قهوه و کتاب در ساری' },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fa" dir="rtl"><body>{children}<PwaInstaller /></body></html>
}
