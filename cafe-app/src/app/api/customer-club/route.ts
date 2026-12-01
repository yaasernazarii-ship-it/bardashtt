import { NextResponse } from 'next/server'
import { parseClubMember, registerClubMember } from '@/lib/customer-club'

export async function POST(request: Request) {
  const input = parseClubMember(await request.json().catch(() => null))
  if (!input) return NextResponse.json({ error: 'نام و نام خانوادگی و شماره موبایل معتبر را وارد کنید.' }, { status: 400 })
  try {
    await registerClubMember(input)
    return NextResponse.json({ message: 'عضویت شما با موفقیت ثبت شد.' }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'ثبت عضویت انجام نشد؛ دوباره تلاش کنید.' }, { status: 500 })
  }
}
