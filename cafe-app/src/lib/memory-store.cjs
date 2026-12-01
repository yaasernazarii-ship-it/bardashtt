const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

function createMemoryStore(root) {
  const directory = path.join(root, 'data', 'memory-photos')
  const database = path.join(root, 'data', 'memories.json')
  const lock = path.join(root, 'data', '.memories-lock')

  async function exclusive(operation) {
    await fs.mkdir(directory, { recursive: true })
    const deadline = Date.now() + 10000
    for (;;) {
      try { await fs.mkdir(lock); break }
      catch (error) {
        if (error.code !== 'EEXIST' || Date.now() >= deadline) throw error
        await new Promise(resolve => setTimeout(resolve, 15))
      }
    }
    try { return await operation() }
    finally { await fs.rmdir(lock) }
  }

  async function read() {
    try { return JSON.parse(await fs.readFile(database, 'utf8')) }
    catch (error) { if (error.code === 'ENOENT') return []; throw error }
  }

  async function write(items) {
    const temporary = `${database}.${randomUUID()}.tmp`
    await fs.writeFile(temporary, JSON.stringify(items, null, 2), 'utf8')
    await fs.rename(temporary, database)
  }

  function filePath(id, size) {
    if (!/^[a-f0-9-]{36}$/.test(id) || (size !== 'thumb' && size !== 'large')) throw new Error('Invalid memory image')
    return path.join(directory, `${id}-${size}.webp`)
  }

  async function removeFiles(id) {
    for (const size of ['thumb', 'large']) {
      try { await fs.unlink(filePath(id, size)) }
      catch (error) { if (error.code !== 'ENOENT') throw error }
    }
  }

  const newest = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)

  return {
    list() {
      return exclusive(async () => (await read()).sort(newest))
    },
    add(input, images) {
      return exclusive(async () => {
        const items = await read()
        const item = { id: randomUUID(), caption: input.caption, width: input.width, height: input.height, createdAt: new Date().toISOString() }
        for (const size of ['thumb', 'large']) await fs.writeFile(filePath(item.id, size), images[size], { flag: 'wx' })
        try { await write([item, ...items]) }
        catch (error) { await removeFiles(item.id); throw error }
        return item
      })
    },
    image(id, size) {
      return exclusive(async () => {
        if (!(await read()).some(item => item.id === id)) return null
        try { return await fs.readFile(filePath(id, size)) }
        catch (error) { if (error.code === 'ENOENT') return null; throw error }
      })
    },
    update(id, caption) {
      return exclusive(async () => {
        const items = await read()
        const item = items.find(item => item.id === id)
        if (!item) return null
        item.caption = caption
        await write(items)
        return item
      })
    },
    remove(id) {
      return exclusive(async () => {
        const items = await read()
        if (!items.some(item => item.id === id)) return false
        await removeFiles(id)
        await write(items.filter(item => item.id !== id))
        return true
      })
    },
  }
}
module.exports = { createMemoryStore }
