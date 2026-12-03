import { Check, RotateCcw } from 'lucide-react'
import { useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** How far left a card must go, as a share of its width, to count as a swipe. */
const THRESHOLD = 0.35
/** Below this, a press stays a tap that opens the item. */
const DEAD_ZONE = 8

/**
 * A card that marks its item read (or unread) when swiped left, on touch screens.
 * `touch-action: pan-y` leaves vertical scrolling to the browser, which cancels the gesture when it scrolls.
 */
export function SwipeToRead({ read, label, onSwipe, children }: { read: boolean; label: string; onSwipe: () => void; children: ReactNode }) {
  const [offset, setOffset] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const start = useRef<{ x: number; width: number; id: number } | null>(null)
  const moved = useRef(false)

  function reset() {
    start.current = null
    setOffset(0)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse') return
    start.current = { x: event.clientX, width: event.currentTarget.offsetWidth || 360, id: event.pointerId }
    moved.current = false
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!start.current || event.pointerId !== start.current.id) return
    const dx = Math.min(0, event.clientX - start.current.x)
    if (!moved.current && Math.abs(dx) < DEAD_ZONE) return
    moved.current = true
    setOffset(dx)
  }

  function onPointerUp() {
    if (!start.current) return
    const done = -offset >= start.current.width * THRESHOLD
    start.current = null
    if (!done) {
      setOffset(0)
      return
    }
    setLeaving(true)
    setOffset(-window.innerWidth)
    window.setTimeout(() => {
      onSwipe()
      setLeaving(false)
      setOffset(0)
    }, 160)
  }

  const progress = Math.min(1, -offset / 120)

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-0 flex items-center justify-end gap-2 pr-5 text-sm font-semibold text-primary-foreground',
          read ? 'bg-muted-foreground' : 'bg-primary',
        )}
        style={{ opacity: progress }}
      >
        {read ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
        {label}
      </div>
      <div
        className={cn('relative bg-card touch-pan-y', (leaving || offset === 0) && 'transition-transform duration-150')}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={reset}
        // A swipe is not a tap: the click that follows it must not open the item.
        onClickCapture={(event) => {
          if (!moved.current) return
          moved.current = false
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {children}
      </div>
    </div>
  )
}
