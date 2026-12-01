export type ReflectionInput = { book: string; author: string; excerpt: string; interpretation: string; fullName: string }
export type Reflection = ReflectionInput & { id: string; createdAt: string; likes: number }

export function parseReflection(value: unknown): ReflectionInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const limits = { book: 200, author: 200, excerpt: 400, interpretation: 600, fullName: 120 }
  const result = {} as ReflectionInput
  for (const key of Object.keys(limits) as (keyof ReflectionInput)[]) {
    const field = input[key] ?? (key === 'fullName' ? '' : null)
    if (typeof field !== 'string' || field.length > limits[key] || (key !== 'fullName' && !field.trim())) return null
    result[key] = field.trim()
  }
  return result
}

export function normalizeBook(value: string) {
  return value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim().toLocaleLowerCase('fa')
}

export function selectReflections(items: Reflection[], query: string, sort: 'newest' | 'popular') {
  const search = normalizeBook(query)
  return items.filter(item => normalizeBook(item.book).includes(search)).sort((a, b) =>
    (sort === 'popular' ? b.likes - a.likes : 0) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
}
