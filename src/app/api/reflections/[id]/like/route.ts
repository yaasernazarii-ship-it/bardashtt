import { NextResponse } from 'next/server'
import { likeReflection } from '@/lib/reflections'

export async function POST(_request: Request, { params }: { params: { id: string } }) {
  const item = await likeReflection(params.id)
  return item ? NextResponse.json(item) : NextResponse.json({ error: 'برداشت پیدا نشد.' }, { status: 404 })
}
