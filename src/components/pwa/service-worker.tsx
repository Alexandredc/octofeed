import { useEffect } from 'react'

/** Registers public/sw.js, which only shows an offline screen when the network is gone. Production only. */
export function ServiceWorker() {
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => console.warn('[pwa] service worker not registered', error))
  }, [])
  return null
}
