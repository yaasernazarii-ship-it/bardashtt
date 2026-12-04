export type Memory = { id: string; caption: string; width: number; height: number; createdAt: string }

export const MEMORY_MAX_BYTES = 8 * 1024 * 1024
export const MEMORY_PAGE_SIZE = 24

export function parseMemoryCaption(value: unknown): string | null {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') return null
  const caption = value.trim()
  return Array.from(caption).length > 120 ? null : caption
}

export function memoryRotation(id: string) {
  let hash = 0x811c9dc5
  for (let index = 0; index < id.length; index += 1) { hash ^= id.charCodeAt(index); hash = Math.imul(hash, 0x01000193) }
  return (hash >>> 0) % 801
}

export function memoryTilt(id: string) {
  return (memoryRotation(id) - 400) / 100
}

export function memoryPin(id: string): 'pin' | 'tape' {
  let hash = 0x811c9dc5
  for (let index = id.length - 1; index >= 0; index -= 1) { hash ^= id.charCodeAt(index); hash = Math.imul(hash, 0x01000193) }
  return (hash >>> 0) % 2 ? 'tape' : 'pin'
}
