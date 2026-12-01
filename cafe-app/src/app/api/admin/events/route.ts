import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getEvents, saveEvents } from '@/lib/store'
import { events } from '@/lib/validation'
function auth() { return isAdminToken(cookies().get(adminCookieName())?.value) }
export async function GET() { if (!auth()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); return NextResponse.json(await getEvents(), { headers: { 'Cache-Control': 'no-store' } }) }
export async function PUT(request: Request) { if (!auth()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); const value = events(await request.json()); if (!value) return NextResponse.json({ error: 'اطلاعات رویداد معتبر نیست.' }, { status: 400 }); return NextResponse.json(await saveEvents(value)) }
