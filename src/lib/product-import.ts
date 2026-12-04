import { validProductCategory, type Product } from '@/lib/data'

export function productNumber(value: string) {
  return Number(value.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/[,٬\s]/g, ''))
}

export function parseProductRows(text: string, category: string, stock: number) {
  const products: Omit<Product, 'id'>[] = []
  const errors: string[] = []
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  lines.forEach((line, index) => {
    if (!line.trim()) return
    const cells = line.split('\t').map(cell => cell.trim())
    if (index === 0 && cells[0] === 'نام محصول' && cells[1]?.includes('قیمت')) return
    const [name, rawPrice, rowCategory, rawStock, description = ''] = cells
    const price = productNumber(rawPrice || '')
    const quantity = rawStock ? productNumber(rawStock) : stock
    const selectedCategory = (rowCategory || category).trim()
    if (!name || !rawPrice || !Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(quantity) || quantity < 0 || !validProductCategory(selectedCategory) || cells.length > 5) {
      errors.push(`ردیف ${index + 1}: نام، قیمت صحیح، دسته‌بندی یا موجودی معتبر نیست.`)
      return
    }
    products.push({ name, price, category: selectedCategory, stock: quantity, description, available: quantity > 0, mark: '' })
  })
  if (!products.length && !errors.length) errors.push('حداقل یک ردیف محصول وارد کنید.')
  if (products.length > 500) errors.push('در هر نوبت حداکثر ۵۰۰ محصول ثبت کنید.')
  return { products, errors }
}
