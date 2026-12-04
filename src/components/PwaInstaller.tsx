'use client'

import { useEffect } from 'react'

export function PwaInstaller() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/cafe/sw.js', { scope: '/cafe/' })
  }, [])
  return null
}
