import type { Memory } from './memory-wall'
export function createMemoryStore(root: string): {
  list(): Promise<Memory[]>
  add(input: { caption: string; width: number; height: number }, images: { thumb: Uint8Array; large: Uint8Array }): Promise<Memory>
  image(id: string, size: 'thumb' | 'large'): Promise<Buffer | null>
  update(id: string, caption: string): Promise<Memory | null>
  remove(id: string): Promise<boolean>
}
