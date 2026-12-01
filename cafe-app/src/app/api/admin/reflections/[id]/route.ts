import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { deleteReflection, updateReflection } from '@/lib/reflections'
import { parseReflection } from '@/lib/reflection-input'

function authorized() { return isAdminToken(cookies().get(adminCookieName())?.value) }

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const input = parseReflection(await request.json().catch(() => null))
  if (!input) return NextResponse.json({ error: 'فیلدهای اجباری و محدودیت طول متن را بررسی کنید.' }, { status: 400 })
  const item = await updateReflection(params.id, input)
  return item ? NextResponse.json(item) : NextResponse.json({ error: 'برداشت پیدا نشد.' }, { status: 404 })
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return await deleteReflection(params.id) ? NextResponse.json({ deleted: true }) : NextResponse.json({ error: 'برداشت پیدا نشد.' }, { status: 404 })
}
