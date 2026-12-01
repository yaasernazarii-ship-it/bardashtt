import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getContent, saveContent } from '@/lib/store'
import { content } from '@/lib/validation'
function authorized() { return isAdminToken(cookies().get(adminCookieName())?.value) }
export async function GET() { if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); return NextResponse.json(await getContent(), { headers: { 'Cache-Control': 'no-store' } }) }
export async function PUT(request: Request) { if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); const value = content(await request.json()); if (!value) return NextResponse.json({ error: 'محتوای صفحه معتبر نیست.' }, { status: 400 }); return NextResponse.json(await saveContent(value)) }
