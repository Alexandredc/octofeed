import { useEffect, useRef } from 'react'

export type SessionKey = 'previous' | 'next' | 'summary' | 'save' | 'open'

const KEYS: Record<string, SessionKey> = {
  ArrowLeft: 'previous',
  ArrowRight: 'next',
  e: 'summary',
  s: 'save',
  o: 'open',
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** Global shortcuts of the session screen, ignored while typing in a field. */
export function useSessionKeys(onKey: (key: SessionKey) => void, enabled = true) {
  const handler = useRef(onKey)
  handler.current = onKey

  useEffect(() => {
    if (!enabled) return
    function listener(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
      if (event.target instanceof Element && event.target.closest('dialog, [role="dialog"], [role="alertdialog"]')) return
      // The tour moves with the arrow keys too.
      if (document.body.classList.contains('driver-active')) return
      const key = KEYS[event.key]
      if (!key) return
      event.preventDefault()
      handler.current(key)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [enabled])
}
