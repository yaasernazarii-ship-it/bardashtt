import { promises as fs } from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'

export type ClubMember = { id: string; fullName: string; phone: string; createdAt: string; mafiaInterest?: boolean }
const filePath = path.join(process.cwd(), 'data', 'customer-club.json')
let queue: Promise<unknown> = Promise.resolve()

export function parseClubMember(input: unknown): Pick<ClubMember, 'fullName' | 'phone' | 'mafiaInterest'> | null {
  if (!input || typeof input !== 'object') return null
  const item = input as Record<string, unknown>
  if (typeof item.fullName !== 'string' || typeof item.phone !== 'string') return null
  const fullName = item.fullName.trim().replace(/\s+/g, ' ')
  const phone = item.phone.trim().replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/[\s-]/g, '')
  if (fullName.length < 3 || fullName.length > 100 || /[\u0000-\u001f\u007f]/.test(fullName) || !/^09\d{9}$/.test(phone)) return null
  if (item.mafiaInterest !== undefined && typeof item.mafiaInterest !== 'boolean') return null
  return { fullName, phone, ...(item.mafiaInterest === true ? { mafiaInterest: true } : {}) }
}

export async function getClubMembers(): Promise<ClubMember[]> {
  try {
    const members = JSON.parse(await fs.readFile(filePath, 'utf8')) as Array<Partial<ClubMember> & { smsConsent?: unknown; consentVersion?: unknown }>
    return members.map(member => ({ id: member.id!, fullName: member.fullName!, phone: member.phone!, createdAt: member.createdAt!, ...(member.mafiaInterest === true ? { mafiaInterest: true } : {}) }))
  }  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error }
}

export function registerClubMember(input: NonNullable<ReturnType<typeof parseClubMember>>) {
  const result = queue.then(async () => {
    const members = await getClubMembers()
    const existing = members.find(member => member.phone === input.phone)
    if (existing) {
      if (!input.mafiaInterest || existing.mafiaInterest) return
      existing.mafiaInterest = true
    } else {
      members.unshift({ ...input, id: randomUUID(), createdAt: new Date().toISOString() })
    }
    await fs.mkdir(path.dirname(filePath), { recursive: true })
    const temporary = `${filePath}.tmp`
    await fs.writeFile(temporary, JSON.stringify(members), { mode: 0o600 })
    await fs.rename(temporary, filePath)
  })
  queue = result.catch(() => undefined)
  return result
}

export function clubMembersCsv(members: ClubMember[]) {
  const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" : '') + value.replace(/"/g, '""')}"`
  return '\uFEFF' + [['نام و نام خانوادگی', 'شماره موبایل', 'تاریخ عضویت', 'درخواست تماس شب‌های مافیا'], ...members.map(member => [member.fullName, member.phone, member.createdAt, member.mafiaInterest ? 'بله' : '—'])].map(row => row.map(cell).join(',')).join('\r\n')
}
