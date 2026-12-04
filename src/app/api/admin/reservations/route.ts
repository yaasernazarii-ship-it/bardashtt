import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getReservations, saveReservations } from '@/lib/store'
import { reservations } from '@/lib/validation'
function auth() { return isAdminToken(cookies().get(adminCookieName())?.value) }
export async function GET() { if (!auth()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); return NextResponse.json(await getReservations(), { headers: { 'Cache-Control': 'no-store' } }) }
export async function PUT(request: Request) { if (!auth()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); const value = reservations(await request.json()); if (!value) return NextResponse.json({ error: 'اطلاعات رزرو معتبر نیست.' }, { status: 400 }); return NextResponse.json(await saveReservations(value)) }
