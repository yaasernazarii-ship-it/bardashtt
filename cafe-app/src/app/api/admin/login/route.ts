import { NextResponse } from 'next/server'
import { adminCookieName, createAdminToken, verifyAdminPassword } from '@/lib/admin'

export async function POST(request: Request) {
  const { password } = await request.json() as { password?: string }
  if (!password || !verifyAdminPassword(password)) return NextResponse.json({ error: 'رمز عبور نادرست است یا هنوز تنظیم نشده.' }, { status: 401 })
  const response = NextResponse.json({ ok: true })
  response.cookies.set(adminCookieName(), createAdminToken(), { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 12 })
  return response
}
