import { NextResponse } from 'next/server'
import { createReflection, getReflections } from '@/lib/reflections'
import { parseReflection } from '@/lib/reflection-input'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(await getReflections(), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const input = parseReflection(await request.json().catch(() => null))
  if (!input) return NextResponse.json({ error: 'نام کتاب، نویسنده و متن‌ها را کامل کنید؛ نقل‌قول حداکثر ۴۰۰ و برداشت حداکثر ۶۰۰ کاراکتر است.' }, { status: 400 })
  return NextResponse.json(await createReflection(input), { status: 201 })
}
