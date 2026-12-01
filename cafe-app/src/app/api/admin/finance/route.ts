import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getTransactions, saveTransactions, type Transaction } from '@/lib/store'
function authorized() { return isAdminToken(cookies().get(adminCookieName())?.value) }
export async function GET() { if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); return NextResponse.json((await getTransactions()) || []) }
export async function PUT(request: Request) { if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 }); return NextResponse.json(await saveTransactions(await request.json() as Transaction[])) }
