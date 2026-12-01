import { promises as fs } from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import type { Reflection, ReflectionInput } from './reflection-input'

const storePath = path.join(process.cwd(), 'data', 'reflections.json')
const shared = globalThis as typeof globalThis & { reflectionQueue?: Promise<unknown> }

async function read(): Promise<Reflection[]> {
  try {
    return JSON.parse(await fs.readFile(storePath, 'utf8')) as Reflection[]
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

function mutate<T>(change: (items: Reflection[]) => T): Promise<T> {
  const task = (shared.reflectionQueue || Promise.resolve()).then(async () => {
    const items = await read()
    const result = change(items)
    await fs.mkdir(path.dirname(storePath), { recursive: true })
    const temporary = `${storePath}.${randomUUID()}.tmp`
    await fs.writeFile(temporary, JSON.stringify(items, null, 2), 'utf8')
    await fs.rename(temporary, storePath)
    return result
  })
  shared.reflectionQueue = task.catch(() => undefined)
  return task
}

export async function getReflections() { return read() }
export function createReflection(input: ReflectionInput) {
  return mutate(items => {
    const item: Reflection = { ...input, id: randomUUID(), createdAt: new Date().toISOString(), likes: 0 }
    items.push(item)
    return item
  })
}
export function updateReflection(id: string, input: ReflectionInput) {
  return mutate(items => {
    const item = items.find(entry => entry.id === id)
    if (!item) return null
    Object.assign(item, input)
    return item
  })
}
export function deleteReflection(id: string) {
  return mutate(items => {
    const index = items.findIndex(item => item.id === id)
    if (index === -1) return false
    items.splice(index, 1)
    return true
  })
}
export function likeReflection(id: string) {
  return mutate(items => {
    const item = items.find(entry => entry.id === id)
    if (!item) return null
    item.likes += 1
    return item
  })
}
