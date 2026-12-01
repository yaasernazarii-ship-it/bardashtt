'use client'

import { useRef } from 'react'
import { LayoutGrid, ChevronLeft } from 'lucide-react'
import { ProductIcon } from '@/components/ProductIcon'
import { withCafeBase } from '@/lib/cafe-path'

const categoryImages: Partial<Record<string, string>> = {
  'قهوه': 'coffee',
  'آیس کافی': 'iced-coffee',
  'نوشیدنی سرد': 'iced-coffee',
  'دمنوش': 'tea',
  'چای': 'black-tea',
  'کیک و دسر': 'cake',
  'تست برگر': 'toast-burger',
  'نوشیدنی گرم': 'hot-chocolate',
  'اسنک': 'snack',
  'صبحانه': 'breakfast',
  'اسموتی و آبمیوه': 'smoothie',
  'شیک': 'shake',
  'کتاب': 'book',
  'فرنچ فرایز': 'fries',
  'پاستا': 'pasta',
}

export function CategoryTiles({ categories, active, onSelect, ariaLabel }: { categories: string[]; active: string; onSelect: (category: string) => void; ariaLabel: string }) {
  const rail = useRef<HTMLDivElement>(null)

  function scroll(direction: number) {
    rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.8, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  return <div className="category-rail">
    <button type="button" className="category-rail-arrow category-rail-previous" aria-label="دسته‌های قبلی" onClick={() => scroll(1)}><ChevronLeft aria-hidden="true"/></button>
    <div ref={rail} className="category-tiles" role="group" aria-label={ariaLabel}>
      {categories.map(item => <button type="button" key={item} className={`category-tile${item === active ? ' is-active' : ''}`} aria-pressed={item === active} onClick={() => onSelect(item)}>
        <span className="category-tile-media" aria-hidden="true">{categoryImages[item] ? <img src={withCafeBase(`/images/categories/${categoryImages[item]}.webp`)} alt="" width={320} height={400} loading="lazy" decoding="async"/> : <span className="category-tile-icon">{item === 'همه' ? <LayoutGrid strokeWidth={1.5} focusable="false"/> : <ProductIcon category={item}/>}</span>}</span>
        <span className="category-tile-label">{item === 'همه' ? 'همه محصولات' : item}</span>
      </button>)}
    </div>
    <button type="button" className="category-rail-arrow category-rail-next" aria-label="دسته‌های بعدی" onClick={() => scroll(-1)}><ChevronLeft aria-hidden="true"/></button>
  </div>
}
