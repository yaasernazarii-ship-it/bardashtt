import { createHmac, timingSafeEqual } from 'crypto'

const cookieName = 'bardasht-admin'

function secret() {
  const value = process.env.ADMIN_PASSWORD
  if (!value) throw new Error('ADMIN_PASSWORD is not configured')
  return value
}

export function adminCookieName() {
  return cookieName
}

export function createAdminToken() {
  return createHmac('sha256', secret()).update('bardasht-admin-session').digest('hex')
}

export function isAdminToken(value?: string) {
  if (!value) return false
  try {
    const expected = Buffer.from(createAdminToken())
    const received = Buffer.from(value)
    return expected.length === received.length && timingSafeEqual(expected, received)
  } catch {
    return false
  }
}

export function verifyAdminPassword(value: string) {
  try {
    const expected = Buffer.from(secret())
    const received = Buffer.from(value)
    return expected.length === received.length && timingSafeEqual(expected, received)
  } catch {
    return false
  }
}
