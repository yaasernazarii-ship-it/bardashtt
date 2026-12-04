import { NextResponse } from 'next/server'
import { compressMemory, memories, readMemoryForm } from '@/lib/memories'
import { parseMemoryCaption } from '@/lib/memory-wall'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const from = new URL(request.url).searchParams.get('from')
  const offset = Number.isInteger(Number(from)) && Number(from) > 0 ? Number(from) : 0
  return NextResponse.json((await memories.list()).slice(offset), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  let form: FormData | null
  try { form = await readMemoryForm(request) }
  catch { return NextResponse.json({ error: 'فرم بارگذاری معتبر نیست.' }, { status: 400 }) }
  if (!form) return NextResponse.json({ error: 'حجم عکس نباید بیشتر از ۸ مگابایت باشد.' }, { status: 413 })
  const caption = parseMemoryCaption(form.get('caption') ?? '')
  if (caption === null) return NextResponse.json({ error: 'کپشن حداکثر ۱۲۰ کاراکتر باشد.' }, { status: 400 })
  const file = form.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'یک عکس انتخاب کنید.' }, { status: 400 })
  let image
  try { image = await compressMemory(file) }
  catch { return NextResponse.json({ error: 'فقط عکس ثابت JPG، PNG یا WEBP تا ۸ مگابایت مجاز است؛ ویدیو پذیرفته نمی‌شود.' }, { status: 400 }) }
  const memory = await memories.add({ caption, width: image.width, height: image.height }, { thumb: image.thumb, large: image.large })
  return NextResponse.json(memory, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
