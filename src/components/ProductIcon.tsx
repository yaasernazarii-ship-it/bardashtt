import { BookOpen, CakeSlice, Coffee, GlassWater, Leaf } from 'lucide-react'

export function ProductIcon({ category }: { category: string }) {
  const Icon = category === 'کتاب' ? BookOpen : category === 'کیک و دسر' ? CakeSlice : category === 'نوشیدنی سرد' ? GlassWater : category === 'دمنوش' ? Leaf : Coffee
  return <Icon className="product-icon" aria-hidden="true" focusable="false" strokeWidth={1.5} />
}
