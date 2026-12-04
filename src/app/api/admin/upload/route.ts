import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { promises as fs } from 'fs'
import path from 'path'
import { adminCookieName, isAdminToken } from '@/lib/admin'
export async function POST(request: Request) {
  if (!isAdminToken(cookies().get(adminCookieName())?.value)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const form = await request.formData()
  const files = form.getAll('files').filter((value): value is File => value instanceof File)
  const single = form.get('file')
  if (single instanceof File) files.push(single)
  if (!files.length || files.length > 30) return NextResponse.json({ error: 'بین ۱ تا ۳۰ فایل انتخاب کنید.' }, { status: 400 })
  if (files.reduce((total, file) => total + file.size, 0) > 100 * 1024 * 1024) return NextResponse.json({ error: 'حجم مجموع فایل‌ها نمی‌تواند بیشتر از ۱۰۰ مگابایت باشد.' }, { status: 400 })
  const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }
  const uploads: string[] = []
  const uploadDirectory = path.join(process.cwd(), 'public/uploads')
  await fs.mkdir(uploadDirectory, { recursive: true })
  for (const file of files) {
    const extension = extensions[file.type]
    if (!extension) return NextResponse.json({ error: 'فرمت یکی از فایل‌ها مجاز نیست.' }, { status: 400 })
    if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: 'حداکثر حجم هر فایل ۲۰ مگابایت است.' }, { status: 400 })
    const filename = `${Date.now()}-${crypto.randomUUID()}.${extension}`
    await fs.writeFile(path.join(uploadDirectory, filename), Buffer.from(await file.arrayBuffer()))
    uploads.push(`/cafe/uploads/${filename}`)
  }
  return NextResponse.json({ url: uploads[0], urls: uploads })
}
