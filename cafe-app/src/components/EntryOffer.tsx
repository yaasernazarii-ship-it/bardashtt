'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export function EntryOffer() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [delayPassed, setDelayPassed] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDelayPassed(true), 2500)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const element = dialog.current
    if (!delayPassed || dismissed || !element) return
    const overflow = document.body.style.overflow
    element.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = overflow
    }
  }, [delayPassed, dismissed])

  return <dialog ref={dialog} className="entry-offer" aria-label="پیشنهاد خانه برداشت؛ آموزش بازیگری سینما" onClose={() => setDismissed(true)} onClick={event => {
    if (event.target === event.currentTarget) dialog.current?.close()
  }}>
    <button type="button" className="entry-offer-close" aria-label="بستن پیشنهاد" autoFocus onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true"/></button>
    <img src="/cafe/images/acting-offer.jpeg" alt="پوستر آموزش رایگان بازیگری سینما در خانه برداشت با استاد یاسر نظری؛ اطلاعات و ثبت‌نام در پوستر" width={1055} height={1491} loading="eager" decoding="async"/>
  </dialog>
}
