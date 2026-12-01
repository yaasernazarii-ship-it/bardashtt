import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { memories } from '@/lib/memories'
import { parseMemoryCaption } from '@/lib/memory-wall'

const allowed = () => isAdminToken(cookies().get(adminCookieName())?.value)

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  if (!allowed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const data = await request.json().catch(() => null)
  const caption = parseMemoryCaption(data?.caption ?? '')
  if (!data || caption === null) return NextResponse.json({ error: 'کپشن حداکثر ۱۲۰ کاراکتر باشد.' }, { status: 400 })
  const item = await memories.update(params.id, caption)
  return item ? NextResponse.json(item) : NextResponse.json({ error: 'این خاطره پیدا نشد.' }, { status: 404 })
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  if (!allowed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return await memories.remove(params.id) ? NextResponse.json({ deleted: true }) : NextResponse.json({ error: 'این خاطره پیدا نشد.' }, { status: 404 })
}
