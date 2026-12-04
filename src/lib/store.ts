import { promises as fs } from 'fs'
import path from 'path'
import { initialProducts, type Product } from '@/lib/data'

export type Order = { id: string; customer: string; phone: string; items: { productId: string; quantity: number }[]; status: 'new' | 'preparing' | 'completed'; createdAt: string }
export type Reservation = { id: string; customer: string; phone: string; date: string; time: string; seats: number; status: 'pending' | 'confirmed' | 'cancelled' | 'completed'; source: 'online' | 'in_person'; eventId?: string; amount: number; paid: boolean }
export type EventItem = { id: string; title: string; description: string; date: string; startTime: string; endTime: string; capacity: number; price: number; status: 'draft' | 'published' | 'closed'; image?: string }
export type Transaction = { id: string; type: 'income' | 'expense'; category: string; amount: number; description: string; date: string; productId?: string }
export type ContentBlock = { title: string; body: string; font: string; size: number; position: 'top' | 'center' | 'bottom'; image?: string; video?: string }
export type Account = { id: string; code: string; name: string; type: 'asset' | 'liability' | 'equity' | 'income' | 'expense'; parentId?: string; active: boolean }
export type CashAccount = { id: string; name: string; kind: 'cash' | 'bank' | 'card' | 'credit'; balance: number }
export type Budget = { id: string; category: string; amount: number; period: string }
export type DiscountSchedule = { id: string; title: string; startDate: string; endDate: string; percent: number }
type Store = { products: Product[]; orders: Order[]; transactions: Transaction[]; content: Record<string, ContentBlock>; reservations: Reservation[]; events: EventItem[]; accounts: Account[]; cashAccounts: CashAccount[]; budgets: Budget[]; discounts: DiscountSchedule[] }
const storePath = path.join(process.cwd(), 'data', 'store.json')
let writeQueue: Promise<void> = Promise.resolve()

function withStore<T>(operation: () => Promise<T>) {
  const result = writeQueue.then(operation)
  writeQueue = result.then(() => undefined, () => undefined)
  return result
}
const defaultAccounts: Account[] = [{ id: 'cash', code: '1101', name: 'صندوق', type: 'asset', active: true }, { id: 'bank', code: '1102', name: 'بانک و کارت‌خوان', type: 'asset', active: true }, { id: 'receivable', code: '1103', name: 'حساب‌های دریافتنی', type: 'asset', active: true }, { id: 'payable', code: '2101', name: 'حساب‌های پرداختنی', type: 'liability', active: true }, { id: 'sales', code: '4101', name: 'فروش کافه', type: 'income', active: true }, { id: 'materials', code: '5101', name: 'خرید مواد اولیه', type: 'expense', active: true }, { id: 'overhead', code: '5201', name: 'هزینه‌های جاری', type: 'expense', active: true }]
const defaultCashAccounts: CashAccount[] = [{ id: 'cashbox', name: 'صندوق اصلی', kind: 'cash', balance: 0 }, { id: 'pos', name: 'کارت‌خوان', kind: 'card', balance: 0 }, { id: 'bank-main', name: 'حساب بانکی اصلی', kind: 'bank', balance: 0 }]

async function readStore(): Promise<Store> {
  try {
    const store = JSON.parse(await fs.readFile(storePath, 'utf8')) as Partial<Store>
    const products = (store.products || initialProducts).map(product => ({ ...product, stock: Number.isFinite(product.stock) ? product.stock : product.available ? 20 : 0 }))
    return { products, orders: store.orders || [], transactions: store.transactions || [], content: store.content || {}, reservations: store.reservations || [], events: store.events || [], accounts: store.accounts || defaultAccounts, cashAccounts: store.cashAccounts || defaultCashAccounts, budgets: store.budgets || [], discounts: store.discounts || [] }
  } catch {
    const store = { products: initialProducts, orders: [], transactions: [], content: {}, reservations: [], events: [], accounts: defaultAccounts, cashAccounts: defaultCashAccounts, budgets: [], discounts: [] }
    await writeStore(store)
    return store
  }
}

async function writeStore(store: Store) {
  await fs.mkdir(path.dirname(storePath), { recursive: true })
  await fs.writeFile(storePath, JSON.stringify(store, null, 2), 'utf8')
}

export async function getProducts() { return (await readStore()).products }
export async function saveProducts(products: Product[]) { return withStore(async () => { const store = await readStore(); store.products = products; await writeStore(store); return store.products }) }
export async function getOrders() { return (await readStore()).orders }
export async function getTransactions() { return (await readStore()).transactions }
export async function saveTransactions(transactions: Transaction[]) { return withStore(async () => { const store = await readStore(); store.transactions = transactions; await writeStore(store); return transactions }) }
export async function getContent() { return (await readStore()).content }
export async function saveContent(content: Record<string, ContentBlock>) { return withStore(async () => { const store = await readStore(); store.content = content; await writeStore(store); return content }) }
export async function getReservations() { return (await readStore()).reservations }
export async function saveReservations(reservations: Reservation[]) { return withStore(async () => { const store = await readStore(); store.reservations = reservations; await writeStore(store); return reservations }) }
export async function getEvents() { return (await readStore()).events }
export async function saveEvents(events: EventItem[]) { return withStore(async () => { const store = await readStore(); store.events = events; await writeStore(store); return events }) }
export async function getDiscountSchedules() { return (await readStore()).discounts }
export async function addDiscountSchedule(discount: DiscountSchedule) { return withStore(async () => { const store = await readStore(); store.discounts.unshift(discount); await writeStore(store); return store.discounts }) }
export async function removeDiscountSchedule(id: string) { return withStore(async () => { const store = await readStore(); store.discounts = store.discounts.filter(discount => discount.id !== id); await writeStore(store); return store.discounts }) }
export async function getAccounting() { const store = await readStore(); return { accounts: store.accounts, cashAccounts: store.cashAccounts, budgets: store.budgets, transactions: store.transactions } }
export async function saveAccounting(data: Pick<Store, 'accounts' | 'cashAccounts' | 'budgets' | 'transactions'>) { return withStore(async () => { const store = await readStore(); Object.assign(store, data); await writeStore(store); return getAccounting() }) }