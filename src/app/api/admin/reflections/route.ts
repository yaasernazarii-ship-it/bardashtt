import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getReflections } from '@/lib/reflections'

export async function GET() {
  if (!isAdminToken(cookies().get(adminCookieName())?.value)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await getReflections(), { headers: { 'Cache-Control': 'no-store' } })
}
