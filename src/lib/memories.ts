import sharp from 'sharp'
import { createMemoryStore } from './memory-store.cjs'
import { MEMORY_MAX_BYTES } from './memory-wall'

export const memories = createMemoryStore(process.cwd())
const mimeFormats: Record<string, string> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' }

async function encode(image: sharp.Sharp, width: number) {
  return image.resize(width, null, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
}

export async function compressMemory(file: File) {
  const format = mimeFormats[file.type]
  if (!format || !/\.(jpe?g|png|webp)$/i.test(file.name) || !file.size || file.size > MEMORY_MAX_BYTES) throw new Error('فقط عکس JPG، PNG یا WEBP معتبر تا ۸ مگابایت مجاز است؛ ویدیو پذیرفته نمی‌شود.')
  const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40000000, failOn: 'warning' }).rotate()
  const metadata = await source.metadata()
  if (metadata.format !== format || (metadata.pages || 1) > 1) throw new Error('فقط عکس ثابت و معتبر مجاز است.')
  const [large, thumb] = await Promise.all([encode(source.clone(), 1600), encode(source.clone(), 400)])
  const preview = sharp(large)
  const dimensions = await preview.metadata()
  if (!dimensions.width || !dimensions.height) throw new Error('ابعاد عکس مشخص نشد.')
  return { thumb, large, width: dimensions.width, height: dimensions.height }
}

export async function readMemoryForm(request: Request) {
  const maximum = MEMORY_MAX_BYTES + 65536
  if (Number(request.headers.get('content-length')) > maximum) return null
  const reader = request.body?.getReader()
  if (!reader) return null
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maximum) { await reader.cancel(); return null }
    parts.push(value)
  }
  return new Response(new Uint8Array(Buffer.concat(parts)), { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData()
}
