import { NextResponse } from 'next/server'
import { getDiscountSchedules, getProducts } from '@/lib/store'
import { activeDiscount } from '@/lib/discounts'

export const dynamic = 'force-dynamic'

export async function GET() {
  const products = await getProducts()
  const discount = activeDiscount(await getDiscountSchedules())
  return NextResponse.json(products.map(product => ({ ...product, available: product.available && (product.stock ?? 1) > 0, discountPercent: discount?.percent })), { headers: { 'Cache-Control': 'no-store, max-age=0' } })
}
