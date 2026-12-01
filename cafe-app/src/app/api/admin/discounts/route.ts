import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { addDiscountSchedule, getDiscountSchedules, removeDiscountSchedule } from '@/lib/store'
import { parseDiscount } from '@/lib/discounts'

function authorized() { return isAdminToken(cookies().get(adminCookieName())?.value) }

export async function GET() {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await getDiscountSchedules(), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let input: unknown
  try { input = await request.json() } catch { return NextResponse.json({ error: 'اطلاعات تخفیف معتبر نیست.' }, { status: 400 }) }
  const discount = parseDiscount(input)
  if (!discount) return NextResponse.json({ error: 'عنوان، تاریخ شمسی یا درصد تخفیف معتبر نیست.' }, { status: 400 })
  return NextResponse.json(await addDiscountSchedule({ ...discount, id: randomUUID() }), { status: 201 })
}

export async function DELETE(request: Request) {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'شناسه تخفیف معتبر نیست.' }, { status: 400 })
  return NextResponse.json(await removeDiscountSchedule(id))
}
