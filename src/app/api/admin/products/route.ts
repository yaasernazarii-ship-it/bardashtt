import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { adminCookieName, isAdminToken } from '@/lib/admin'
import { getProducts, saveProducts } from '@/lib/store'
import { validProductCategory, type Product } from '@/lib/data'

function authorized() { return isAdminToken(cookies().get(adminCookieName())?.value) }

export async function GET() {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await getProducts(), { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(request: Request) {
  if (!authorized()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let input: unknown
  try { input = await request.json() } catch { return NextResponse.json({ error: 'اطلاعات ارسالی معتبر نیست.' }, { status: 400 }) }
  if (!Array.isArray(input) || input.length > 1000) return NextResponse.json({ error: 'فهرست محصولات معتبر نیست.' }, { status: 400 })
  const products: Product[] = []
  const ids = new Set<string>()
  for (const item of input) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) || typeof item.name !== 'string' || !item.name.trim() || !validProductCategory(item.category)) return NextResponse.json({ error: 'اطلاعات محصول یا دسته‌بندی معتبر نیست.' }, { status: 400 })
    ids.add(item.id)
    const price = Number(item.price); const stock = Number(item.stock ?? 0)
    if (!Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(stock) || stock < 0) return NextResponse.json({ error: 'قیمت یا موجودی معتبر نیست.' }, { status: 400 })
    const images = Array.isArray(item.images) && item.images.length <= 30 && item.images.every((image: unknown) => typeof image === 'string' && image.startsWith('/uploads/')) ? item.images : []
    products.push({ id: item.id, name: item.name.trim(), category: item.category.trim(), price: Math.round(price), stock: Math.floor(stock), description: typeof item.description === 'string' ? item.description : '', available: Boolean(item.available) && stock > 0, featured: Boolean(item.featured), mark: typeof item.mark === 'string' ? item.mark.slice(0, 8) : '☕', image: typeof item.image === 'string' && item.image.startsWith('/uploads/') ? item.image : images[0], images, video: typeof item.video === 'string' && item.video.startsWith('/uploads/') ? item.video : undefined })
  }
  return NextResponse.json(await saveProducts(products))
}
