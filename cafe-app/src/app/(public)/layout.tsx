import Image from 'next/image'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { EntryOffer } from '@/components/EntryOffer'
import { withCafeBase } from '@/lib/cafe-path'

export default function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="public-site cinematic-site">
    <PublicHeader />
    {children}
    <EntryOffer />
    <footer className="cinematic-footer">
      <div className="footer-identity"><Link href="/cafe" className="cinematic-brand"><Image src={withCafeBase("/images/bardasht-logo.jpeg")} width={42} height={42} alt=""/><span>برداشت</span></Link><p>کافه‌کتاب برداشت؛ تجربه‌ای میان طعم، کتاب و گفتگو.</p></div>
      <div className="footer-links"><Link href="/cafe/menu">منوی کافه</Link><Link href="/cafe/about">دنیای برداشت</Link><Link href="/cafe/contact">تماس و مسیریابی</Link></div>
      <p className="footer-address">ساری، بلوار طالقانی، روبروی شهابی، طالقانی ۱۰<br/><span>© کافه کتاب برداشت</span></p>
    </footer>
  </div>
}
