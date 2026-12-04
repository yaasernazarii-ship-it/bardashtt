import type { DiscountSchedule } from '@/lib/store'

const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' })

export function tehranJalaliDate(date = new Date()) {
  const parts = formatter.formatToParts(date)
  const part = (type: string) => parts.find(item => item.type === type)!.value
  return `${part('year')}/${part('month')}/${part('day')}`
}

export function normalizeJalaliDate(value: unknown) {
  if (typeof value !== 'string') return null
  const digits = value.trim().replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  const match = digits.replace(/-/g, '/').match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  if (!match) return null
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3])
  if (year < 1300 || year > 1600 || month < 1 || month > 12 || day < 1 || day > (month <= 6 ? 31 : 30)) return null
  const normalized = `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`
  // ICU round-trip validates leap-year Esfand without a separate calendar algorithm.
  const approximate = Date.UTC(year + 621, 2, 20) + ((month - 1) * 30 + day - 1) * 86400000
  for (let offset = -3; offset <= 10; offset++) {
    if (tehranJalaliDate(new Date(approximate + offset * 86400000)) === normalized) return normalized
  }
  return null
}

export function activeDiscount(discounts: DiscountSchedule[], now = new Date()) {
  const today = tehranJalaliDate(now)
  return discounts.filter(discount => discount.startDate <= today && today <= discount.endDate).sort((a, b) => b.percent - a.percent)[0] || null
}

export function parseDiscount(input: unknown): Omit<DiscountSchedule, 'id'> | null {
  if (!input || typeof input !== 'object') return null
  const item = input as Record<string, unknown>
  const startDate = normalizeJalaliDate(item.startDate)
  const endDate = normalizeJalaliDate(item.endDate)
  const title = typeof item.title === 'string' ? item.title.trim().replace(/\s+/g, ' ') : ''
  const percentText = typeof item.percent === 'string' ? item.percent.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).trim().replace(/\s*[%٪]$/, '') : item.percent
  const percent = typeof percentText === 'number' || typeof percentText === 'string' ? Number(percentText) : NaN
  if (!startDate || !endDate || startDate > endDate || !title || title.length > 100 || /[\u0000-\u001f\u007f]/.test(title) || !Number.isInteger(percent) || percent < 1 || percent > 100) return null
  return { title, startDate, endDate, percent }
}
