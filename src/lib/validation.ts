import type { Account, Budget, CashAccount, ContentBlock, EventItem, Reservation, Transaction } from '@/lib/store'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value.trim() : null
const id = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : null
const number = (value: unknown, min: number, max: number, integer = false) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= min && parsed <= max && (!integer || Number.isInteger(parsed)) ? parsed : null
}
const date = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : null
const time = (value: unknown) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null
const oneOf = <T extends string>(value: unknown, choices: readonly T[]): value is T => typeof value === 'string' && choices.includes(value as T)

export function reservations(value: unknown): Reservation[] | null {
  if (!Array.isArray(value) || value.length > 1000) return null
  const result: Reservation[] = []
  for (const item of value) {
    if (!isRecord(item)) return null
    const recordId = id(item.id); const customer = text(item.customer, 120); const phone = text(item.phone, 30); const reservationDate = date(item.date); const reservationTime = time(item.time); const seats = number(item.seats, 1, 100, true); const amount = number(item.amount, 0, 1_000_000_000, true)
    const eventId = item.eventId === undefined ? undefined : id(item.eventId)
    if (!recordId || !customer || !phone || !reservationDate || !reservationTime || seats === null || amount === null || !oneOf(item.status, ['pending', 'confirmed', 'cancelled', 'completed'] as const) || !oneOf(item.source, ['online', 'in_person'] as const) || typeof item.paid !== 'boolean' || (item.eventId !== undefined && !eventId)) return null
    result.push({ id: recordId, customer, phone, date: reservationDate, time: reservationTime, seats, status: item.status, source: item.source, amount, paid: item.paid, ...(eventId ? { eventId } : {}) })
  }
  return result
}

export function events(value: unknown): EventItem[] | null {
  if (!Array.isArray(value) || value.length > 500) return null
  const result: EventItem[] = []
  for (const item of value) {
    if (!isRecord(item)) return null
    const recordId = id(item.id); const title = text(item.title, 160); const description = typeof item.description === 'string' && item.description.length <= 4000 ? item.description.trim() : null; const eventDate = date(item.date); const startTime = time(item.startTime); const endTime = time(item.endTime); const capacity = number(item.capacity, 1, 10_000, true); const price = number(item.price, 0, 1_000_000_000, true)
    if (!recordId || !title || description === null || !eventDate || !startTime || !endTime || startTime >= endTime || capacity === null || price === null || !oneOf(item.status, ['draft', 'published', 'closed'] as const) || (item.image !== undefined && (typeof item.image !== 'string' || !item.image.startsWith('/cafe/uploads/')))) return null
    result.push({ id: recordId, title, description, date: eventDate, startTime, endTime, capacity, price, status: item.status, ...(typeof item.image === 'string' ? { image: item.image } : {}) })
  }
  return result
}

export function content(value: unknown): Record<string, ContentBlock> | null {
  if (!isRecord(value) || Object.keys(value).length > 20) return null
  const result: Record<string, ContentBlock> = {}
  for (const [key, item] of Object.entries(value)) {
    if (!/^[a-z]{1,30}$/.test(key) || !isRecord(item)) return null
    const title = typeof item.title === 'string' && item.title.length <= 300 ? item.title.trim() : null; const body = typeof item.body === 'string' && item.body.length <= 5000 ? item.body.trim() : null; const font = oneOf(item.font, ['Noto Naskh Arabic', 'Amiri', 'Playfair Display'] as const) ? item.font as string : null; const size = number(item.size, 12, 72, true)
    if (title === null || body === null || !font || size === null || !oneOf(item.position, ['top', 'center', 'bottom'] as const) || (item.image !== undefined && (typeof item.image !== 'string' || !item.image.startsWith('/cafe/uploads/'))) || (item.video !== undefined && (typeof item.video !== 'string' || !item.video.startsWith('/cafe/uploads/')))) return null
    result[key] = { title, body, font, size, position: item.position, ...(typeof item.image === 'string' ? { image: item.image } : {}), ...(typeof item.video === 'string' ? { video: item.video } : {}) }
  }
  return result
}

export function accounting(value: unknown): Pick<{ accounts: Account[]; cashAccounts: CashAccount[]; budgets: Budget[]; transactions: Transaction[] }, 'accounts' | 'cashAccounts' | 'budgets' | 'transactions'> | null {
  if (!isRecord(value) || !Array.isArray(value.accounts) || !Array.isArray(value.cashAccounts) || !Array.isArray(value.budgets) || !Array.isArray(value.transactions) || value.accounts.length > 200 || value.cashAccounts.length > 100 || value.budgets.length > 500 || value.transactions.length > 10_000) return null
  const accounts: Account[] = []; const cashAccounts: CashAccount[] = []; const budgets: Budget[] = []; const transactions: Transaction[] = []
  for (const item of value.accounts) { if (!isRecord(item)) return null; const recordId = id(item.id); const code = text(item.code, 30); const name = text(item.name, 120); if (!recordId || !code || !name || !oneOf(item.type, ['asset', 'liability', 'equity', 'income', 'expense'] as const) || typeof item.active !== 'boolean' || (item.parentId !== undefined && !id(item.parentId))) return null; accounts.push({ id: recordId, code, name, type: item.type, active: item.active, ...(typeof item.parentId === 'string' ? { parentId: item.parentId } : {}) }) }
  for (const item of value.cashAccounts) { if (!isRecord(item)) return null; const recordId = id(item.id); const name = text(item.name, 120); const balance = number(item.balance, -1_000_000_000_000, 1_000_000_000_000); if (!recordId || !name || balance === null || !oneOf(item.kind, ['cash', 'bank', 'card', 'credit'] as const)) return null; cashAccounts.push({ id: recordId, name, kind: item.kind, balance }) }
  for (const item of value.budgets) { if (!isRecord(item)) return null; const recordId = id(item.id); const category = text(item.category, 120); const amount = number(item.amount, 0, 1_000_000_000, true); const period = typeof item.period === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(item.period) ? item.period : null; if (!recordId || !category || amount === null || !period) return null; budgets.push({ id: recordId, category, amount, period }) }
  for (const item of value.transactions) { if (!isRecord(item)) return null; const recordId = id(item.id); const category = text(item.category, 120); const amount = number(item.amount, 1, 1_000_000_000, true); const description = typeof item.description === 'string' && item.description.length <= 1000 ? item.description.trim() : null; const transactionDate = date(item.date); if (!recordId || !category || amount === null || description === null || !transactionDate || !oneOf(item.type, ['income', 'expense'] as const) || (item.productId !== undefined && !id(item.productId))) return null; transactions.push({ id: recordId, type: item.type, category, amount, description, date: transactionDate, ...(typeof item.productId === 'string' ? { productId: item.productId } : {}) }) }
  return { accounts, cashAccounts, budgets, transactions }
}
