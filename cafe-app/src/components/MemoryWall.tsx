'use client'

import { ChangeEvent, MouseEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Camera, ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react'
import { MEMORY_MAX_BYTES, memoryPin, memoryRotation, memoryTilt, parseMemoryCaption, type Memory } from '@/lib/memory-wall'

const PAGE = 24
const BATCH = PAGE

function useColumns() {
  const [width, setWidth] = useState(0)
  const frame = useRef(0)
  useEffect(() => {
    function update() { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => setWidth(window.innerWidth)) }
    update()
    window.addEventListener('resize', update)
    return () => { cancelAnimationFrame(frame.current); window.removeEventListener('resize', update) }
  }, [])
  return width < 761 ? 3 : width < 1180 ? 4 : width < 1440 ? 5 : 6
}

function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric' })
}

function Polaroid({ memory, opening = false }: { memory: Memory; opening?: boolean }) {
  const shape = memory.width / memory.height
  const ratio = shape > 1.25 ? 'wide' : shape < 0.85 ? 'tall' : 'square'
  const tilt = memoryTilt(memory.id).toFixed(2)
  const shift = (memoryRotation(memory.id) % 7) - 3
  return <div className={`memory-polaroid memory-${ratio}${opening ? ' memory-drop' : ''}`} style={{ '--memory-rotation': `${tilt}deg`, '--memory-shift': `${shift}px` } as React.CSSProperties}>
    <span className={`memory-${memoryPin(memory.id)}`} aria-hidden="true"/>
    <img src={`/cafe/api/memories/${memory.id}/image`} alt={memory.caption || 'خاطره‌ای از مهمان‌های کافه'} width={memory.width} height={memory.height} loading="lazy" decoding="async" onLoad={event => event.currentTarget.parentElement?.setAttribute('data-ready', '')}/>
    {memory.caption && <span className="memory-polaroid-caption" title={memory.caption}>{memory.caption}</span>}
  </div>
}

export function MemoryWall({ initial }: { initial: Memory[] }) {
  const columns = useColumns()
  const [items, setItems] = useState(initial)
  const [loaded, setLoaded] = useState(initial.length)
  const [dragging, setDragging] = useState(false)
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState({ url: '', width: 0, height: 0 })
  const [caption, setCaption] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [newId, setNewId] = useState('')
  const [viewer, setViewer] = useState<{ id: string; direction: number } | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const dragStart = useRef(0)
  const sentinel = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const more = items.length > loaded

  useLayoutEffect(() => {
    if (!columns || !board.current || !more) return
    const figure = board.current.querySelector<HTMLElement>('.memory-polaroid')
    if (!figure) return
    const style = getComputedStyle(figure)
    const size = figure.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
    if (board.current.scrollHeight - size * 2 < window.innerHeight) setLoaded(count => Math.min(items.length, count + BATCH))
  })

  useEffect(() => {
    const element = sentinel.current
    if (!element || !more) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setLoaded(count => Math.min(items.length, count + BATCH))
    }, { rootMargin: '600px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [more, items.length])

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    let cancelled = false
    setPreview({ url, width: 0, height: 0 })
    const image = new Image()
    image.onload = () => { if (!cancelled) setPreview({ url, width: image.naturalWidth, height: image.naturalHeight }) }
    image.src = url
    return () => { cancelled = true; URL.revokeObjectURL(url) }
  }, [file])

  useEffect(() => {
    if (!open || !dialog.current) return
    const element = dialog.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = overflow
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    if (!viewer) return
    const id = viewer.id
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') setViewer(null)
      if (event.key === 'ArrowLeft') setViewer(current => current && { id: step(current.id, 1), direction: 1 })
      if (event.key === 'ArrowRight') setViewer(current => current && { id: step(current.id, -1), direction: -1 })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [viewer])

  function step(id: string, direction: number) {
    const index = items.findIndex(item => item.id === id)
    return items[Math.min(items.length - 1, Math.max(0, index + direction))].id
  }

  function openUpload(event: MouseEvent<HTMLElement>) {
    trigger.current = event.currentTarget
    setError(''); setNotice(''); setFile(null); setCaption(''); setOpen(true)
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0]
    event.target.value = ''
    if (!next) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type) || !next.size || next.size > MEMORY_MAX_BYTES) { setError('فقط عکس JPG، PNG یا WEBP تا ۸ مگابایت.'); return }
    setError(''); setFile(next)
  }

  function drop(event: React.DragEvent<HTMLLabelElement>) {
    event.preventDefault(); setDragging(false)
    const next = event.dataTransfer.files?.[0]
    if (!next) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type) || !next.size || next.size > MEMORY_MAX_BYTES) { setError('فقط عکس JPG، PNG یا WEBP تا ۸ مگابایت.'); return }
    setError(''); setFile(next)
  }

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !file || !preview.width) return
    const text = parseMemoryCaption(caption)
    if (text === null) { setError('کپشن حداکثر ۱۲۰ کاراکتر باشد.'); return }
    setSaving(true); setError('')
    try {
      const body = new FormData()
      body.append('file', file); body.append('caption', text)
      const response = await fetch('/cafe/api/memories', { method: 'POST', body })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'گذاشتن عکس انجام نشد.')
      setItems(current => [data, ...current]); setLoaded(count => count + 1); setNewId(data.id)
      setOpen(false); setFile(null); setCaption(''); setNotice('عکست روی دیوار نشست؛ ممنون که خاطره‌ات را ماندگار کردی.')
    } catch (error) { setError(error instanceof Error ? error.message : 'ارتباط برقرار نشد؛ دوباره تلاش کن.') }
    finally { setSaving(false) }
  }

  const visible = items.slice(0, loaded)
  const viewers = viewer ? items.findIndex(item => item.id === viewer.id) : -1
  const shown = viewers >= 0 ? items[viewers] : null

  return <section id="memory-wall" className={`memory-wall${newId ? ' memory-has-new' : ''}${items.length ? '' : ' is-empty'}`} aria-labelledby="memory-wall-title">
    <div className="memory-chrome">
      <span className="memory-lamp" aria-hidden="true"><span className="memory-lamp-shade"/><span className="memory-lamp-glow"/></span>
      <span className="memory-plant memory-plant-left" aria-hidden="true">{['','','','','','','',''].map((_, index) => <i key={index}/>)}</span>
      <span className="memory-plant memory-plant-shelf" aria-hidden="true">{['','','',''].map((_, index) => <i key={index}/>)}</span>
      <span className="memory-books" aria-hidden="true">{Array.from({ length: 17 }, (_, index) => <i key={index} style={{ '--book': index } as React.CSSProperties}/>)}<span className="memory-shelf"/></span>
    </div>
    <div className="memory-wall-inner">
      <header className="memory-wall-intro">
        <p className="eyebrow">از مهمان‌های برداشت</p>
        <h1 id="memory-wall-title">دیوار خاطرات</h1>
        <p>عکس‌هات رو با ما به اشتراک بذار... تا کنار هم خاطره‌هامون موندگار بشن.</p>
        <button type="button" className="memory-note" aria-haspopup="dialog" onClick={openUpload}>
          <span className="memory-note-text">عکست رو اینجا بذار</span>
          <span className="memory-note-arrow" aria-hidden="true"><svg viewBox="0 0 90 46" fill="none"><path d="M2 38c22 2 34-9 44-22 3-4 7-8 11-6 3 2 1 7-2 9-4 3-9 2-11-2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg></span>
          <span className="memory-note-heart" aria-hidden="true">♡</span>
        </button>
      </header>
      <div ref={board} className="memory-board">
        {Array.from({ length: columns }, (_, column) => <div className="memory-column" key={column}>{visible.map((memory, index) => index % columns === column && <button type="button" key={memory.id} className="memory-figure" aria-haspopup="dialog" aria-label={memory.caption ? `خاطره: ${memory.caption}` : `خاطره ${dateLabel(memory.createdAt)}`} onClick={event => { trigger.current = event.currentTarget; setViewer({ id: memory.id, direction: 0 }) }}><Polaroid memory={memory} opening={memory.id === newId}/></button>)}</div>)}
        {!items.length && <p className="memory-empty">دیوار هنوز خالی است؛ اولین خاطره را تو بگذار.</p>}
        <div ref={sentinel} className="memory-sentinel" aria-hidden="true"/>
      </div>
      <p className="memory-more" role="status">{more ? 'در حال آوردن خاطره‌های بیشتر…' : items.length ? 'همهٔ خاطره‌ها روی دیوارند.' : ''}</p>
      <p className="memory-notice" role="status">{notice}</p>
    </div>
    {open && <dialog ref={dialog} className="memory-dialog" aria-labelledby="memory-dialog-title" onCancel={event => { event.preventDefault(); if (!saving) setOpen(false) }} onClick={event => { if (event.target === event.currentTarget && !saving) setOpen(false) }}>
      <div className="memory-sheet"><span className="memory-handle" aria-hidden="true"/>
        <header><div><h2 id="memory-dialog-title">عکسی به یادگار بگذار</h2><p>فقط عکس؛ دلت را هم به کپشنش بگو.</p></div><button type="button" className="memory-close" autoFocus aria-label="بستن" disabled={saving} onClick={() => setOpen(false)}><X size={22} aria-hidden="true"/></button></header>
        <form onSubmit={publish}>
          <div className="memory-sheet-scroll">
            <label className={`memory-picker${file ? ' has-photo' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={drop}>
              {file && preview.width ? <span className="memory-preview-polaroid" style={{ aspectRatio: `${preview.width} / ${preview.height}` }}><img src={preview.url} alt="پیش‌نمایش عکس انتخاب‌شده"/></span> : <><ImagePlus size={38} aria-hidden="true"/><strong>{dragging ? 'رهایش کن تا روی دیوار بنشیند' : 'عکست را اینجا بگذار'}</strong><small>یا برای انتخاب لمس کن · JPG، PNG، WEBP تا ۸ مگابایت</small></>}
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="انتخاب عکس" disabled={saving} onChange={choose}/>
            </label>
            {file && <button type="button" className="memory-replace" onClick={() => setFile(null)} disabled={saving}><Camera size={15} aria-hidden="true"/> عکس دیگری بگذار</button>}
            <label className="memory-caption-field" htmlFor="memory-caption">کپشن (اختیاری)<textarea id="memory-caption" rows={2} maxLength={120} value={caption} disabled={saving} placeholder="یک جمله کوتاه از این لحظه…" onChange={event => setCaption(event.target.value)}/><small>{Array.from(caption).length.toLocaleString('fa-IR')} / ۱۲۰</small></label>
            <p role="alert" className="memory-error">{error}</p>
          </div>
          <footer><button type="submit" className="memory-submit" disabled={saving || !file || !preview.width}>{saving ? 'در حال گذاشتن…' : 'بگذار روی دیوار'}</button></footer>
        </form>
      </div>
    </dialog>}
    {shown && <div className="memory-viewer" role="dialog" aria-modal="true" aria-label="نمایش عکس روی دیوار" onClick={() => setViewer(null)}>
      <button type="button" className="memory-viewer-close" aria-label="بستن" onClick={() => setViewer(null)}><X size={26} aria-hidden="true"/></button>
      {viewers < items.length - 1 && <button type="button" className="memory-viewer-nav memory-viewer-previous" aria-label="عکس قبلی" onClick={event => { event.stopPropagation(); setViewer({ id: step(shown.id, -1), direction: -1 }) }}><ChevronRight aria-hidden="true"/></button>}
      <div className="memory-viewer-photo" key={shown.id} onClick={event => event.stopPropagation()} onPointerDown={event => { dragStart.current = event.clientX }} onPointerUp={event => { if (Math.abs(event.clientX - dragStart.current) < 40) return; setViewer({ id: step(shown.id, event.clientX > dragStart.current ? -1 : 1), direction: event.clientX > dragStart.current ? -1 : 1 }) }}>
        <div className="memory-viewer-polaroid" style={{ aspectRatio: `${shown.width} / ${shown.height}` }}>
          <img src={`/cafe/api/memories/${shown.id}/image?size=large`} alt={shown.caption || 'خاطره‌ای از مهمان‌های کافه'} width={shown.width} height={shown.height}/>
          <div className="memory-viewer-meta"><time dateTime={shown.createdAt}>{dateLabel(shown.createdAt)}</time>{shown.caption && <p>{shown.caption}</p>}</div>
        </div>
      </div>
      {viewers > 0 && <button type="button" className="memory-viewer-nav memory-viewer-next" aria-label="عکس بعدی" onClick={event => { event.stopPropagation(); setViewer({ id: step(shown.id, 1), direction: 1 }) }}><ChevronLeft aria-hidden="true"/></button>}
    </div>}
  </section>
}
