import { NextResponse } from 'next/server'
import { memories } from '@/lib/memories'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const size = new URL(request.url).searchParams.get('size') === 'large' ? 'large' : 'thumb'
  const image = await memories.image(params.id, size)
  if (!image) return NextResponse.json({ error: 'تصویر پیدا نشد.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
}
