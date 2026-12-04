export type Product = { id: string; name: string; category: string; price: number; description: string; available: boolean; stock: number; featured?: boolean; mark: string; image?: string; images?: string[]; video?: string; discountPercent?: number }

export const categories = ['همه', 'قهوه', 'نوشیدنی سرد', 'دمنوش', 'کیک و دسر', 'کتاب']
export function validProductCategory(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80 && value.trim() !== 'همه' && !/[\u0000-\u001f\u007f]/.test(value)
}

export function getProductCategories(products: Pick<Product, 'category'>[]) {
  return Array.from(new Set([...categories, ...products.map(product => product.category.trim()).filter(validProductCategory)]))
}

export const initialProducts: Product[] = [
  { id: 'latte', name: 'لاته برداشت', category: 'قهوه', price: 128000, description: 'اسپرسو، شیر تازه و کارامل نمکی', available: true, stock: 20, featured: true, mark: '☕' },
  { id: 'americano', name: 'امریکانو', category: 'قهوه', price: 98000, description: 'دابل شات اسپرسو و آب تصفیه‌شده', available: true, stock: 20, mark: '●' },
  { id: 'cold-brew', name: 'کولد برو تونیک', category: 'نوشیدنی سرد', price: 145000, description: 'کولد برو، تونیک و پرتقال تازه', available: true, stock: 20, featured: true, mark: '◌' },
  { id: 'tea', name: 'دمنوش عصرانه', category: 'دمنوش', price: 105000, description: 'به‌لیمو، گل‌محمدی و عسل', available: true, stock: 20, mark: '✿' },
  { id: 'cheesecake', name: 'چیزکیک سن‌سباستین', category: 'کیک و دسر', price: 165000, description: 'با سس کارامل و نمک دریایی', available: true, stock: 20, featured: true, mark: '◒' },
  { id: 'book', name: 'صد سال تنهایی', category: 'کتاب', price: 340000, description: 'گابریل گارسیا مارکز', available: false, stock: 0, mark: '▰' },
]

export const toman = (value: number) => `${value.toLocaleString('fa-IR')} تومان`
