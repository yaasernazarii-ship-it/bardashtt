import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getAccounting, saveAccounting } from '@/lib/store'
import { accounting } from '@/lib/validation'
const allowed = () => isAdminToken(cookies().get(adminCookieName())?.value)
export async function GET() { if (!allowed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); return NextResponse.json(await getAccounting(), { headers: { 'Cache-Control': 'no-store' } }) }
export async function PUT(request: Request) { if (!allowed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); const value = accounting(await request.json()); if (!value) return NextResponse.json({ error: 'اطلاعات حسابداری معتبر نیست.' }, { status: 400 }); return NextResponse.json(await saveAccounting(value)) }
