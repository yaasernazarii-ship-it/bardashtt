import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { clubMembersCsv, getClubMembers } from '@/lib/customer-club'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!isAdminToken(cookies().get(adminCookieName())?.value)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const members = await getClubMembers()
  if (new URL(request.url).searchParams.get('format') === 'csv') return new Response(clubMembersCsv(members), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="customer-club.csv"', 'Cache-Control': 'no-store' } })
  return NextResponse.json(members, { headers: { 'Cache-Control': 'no-store' } })
}
