import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { useI18n } from '@/i18n/i18n-provider'
import { getMatinal, requestMatinal } from '@/server/matinal.functions'
import type { MatinalView } from '@/server/matinal/matinal.server'

export type MatinalState = Awaited<ReturnType<typeof getMatinal>>

export const SPEEDS = [1, 1.25, 1.5] as const
export type Speed = (typeof SPEEDS)[number]
const POLL_MS = 4000

export interface MatinalContextValue {
  matinal: MatinalView | null
  preparing: boolean
  /** True once playback started, until the matinal is remade. */
  active: boolean
  playing: boolean
  chapter: number
  position: number
  duration: number
  speed: Speed
  prepare: () => Promise<void>
  toggle: () => void
  goTo: (chapter: number, play?: boolean) => void
  seek: (seconds: number) => void
  cycleSpeed: () => void
  chapterLabel: (index: number) => string
}

const MatinalContext = createContext<MatinalContextValue | null>(null)

/** Null outside the provider, so parts of the app can render without the player. */
export function useMatinal(): MatinalContextValue | null {
  return useContext(MatinalContext)
}

/** Holds today's matinal and its one `<audio>` element, above the routes so playback survives navigation. */
export function MatinalProvider({ initial, children }: { initial?: MatinalState; children: ReactNode }) {
  const { t } = useI18n()
  const audio = useRef<HTMLAudioElement>(null)
  const autoplay = useRef(false)
  const [state, setState] = useState<MatinalState | null>(initial ?? null)
  const [starting, setStarting] = useState(false)
  const [active, setActive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [chapter, setChapter] = useState(0)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState<Speed>(1)

  const matinal = state?.matinal ?? null
  const preparing = starting || state?.running === true || matinal?.status === 'generating'
  const ready = matinal?.status === 'ready' && !preparing ? matinal : null
  const chapters = ready?.chapters ?? []

  const [loadedId, setLoadedId] = useState<string | null>(null)
  if ((ready?.id ?? null) !== loadedId) {
    setLoadedId(ready?.id ?? null)
    setChapter(0)
    setPosition(0)
    setDuration(ready?.chapters[0]?.seconds ?? 0)
    setPlaying(false)
    if (!ready) setActive(false)
  }

  const load = useCallback(() => {
    getMatinal()
      .then((next) => {
        setState(next)
        if (!next.running && next.matinal?.status !== 'generating') setStarting(false)
      })
      .catch((error: unknown) => console.error('Could not load the matinal', error))
  }, [])

  useEffect(() => {
    if (!initial) load()
  }, [initial, load])

  // A matinal made at the brief time while the tab sat in the background shows up when you come back.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !active) load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [active, load])

  useEffect(() => {
    if (!preparing) return
    const timer = setInterval(load, POLL_MS)
    return () => clearInterval(timer)
  }, [preparing, load])

  useEffect(() => {
    const element = audio.current
    if (!element) return
    element.playbackRate = speed
    if (autoplay.current) {
      autoplay.current = false
      void element.play().catch(() => setPlaying(false))
    }
  }, [chapter, speed, loadedId])

  const prepare = useCallback(async () => {
    audio.current?.pause()
    setActive(false)
    setStarting(true)
    try {
      await requestMatinal()
    } catch (error) {
      console.error('Could not start the matinal', error)
      setStarting(false)
    }
  }, [])

  const toggle = useCallback(() => {
    const element = audio.current
    if (!element) return
    if (element.paused) void element.play().catch(() => setPlaying(false))
    else element.pause()
  }, [])

  const goTo = (next: number, play = playing) => {
    if (next < 0 || next >= chapters.length) return
    autoplay.current = play
    setPosition(0)
    setDuration(chapters[next]?.seconds ?? 0)
    if (next === chapter) {
      if (audio.current) audio.current.currentTime = 0
      if (play) void audio.current?.play().catch(() => setPlaying(false))
      autoplay.current = false
      return
    }
    setChapter(next)
  }

  const seek = (seconds: number) => {
    setPosition(seconds)
    if (audio.current) audio.current.currentTime = seconds
  }

  const cycleSpeed = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)

  const chapterLabel = (index: number) => {
    const entry = chapters[index]
    if (!entry) return ''
    if (entry.itemId === null) return index === 0 ? t('matinal.intro') : t('matinal.outro')
    return entry.title
  }

  // The Mac's media keys and Control Center drive the matinal, even with the tab in the background.
  const label = chapterLabel(chapter)
  const title = t('matinal.title')
  const controls = useRef({ goTo, seek })
  controls.current = { goTo, seek }
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const session = navigator.mediaSession
    if (typeof MediaMetadata !== 'undefined') {
      session.metadata = new MediaMetadata({ title: label, artist: 'Octofeed', album: title, artwork: [{ src: '/octofeed-app-icon-dark.svg', type: 'image/svg+xml' }] })
    }
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => void audio.current?.play()],
      ['pause', () => audio.current?.pause()],
      ['previoustrack', () => controls.current.goTo(chapter - 1, true)],
      ['nexttrack', () => controls.current.goTo(chapter + 1, true)],
      ['seekto', (details) => details.seekTime !== undefined && controls.current.seek(details.seekTime)],
    ]
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler)
      } catch {
        // Older browsers reject actions they don't know.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null)
        } catch {
          // Same as above.
        }
      }
    }
  }, [active, chapter, label, title])

  const value: MatinalContextValue = {
    matinal,
    preparing,
    active,
    playing,
    chapter,
    position,
    duration,
    speed,
    prepare,
    toggle,
    goTo,
    seek,
    cycleSpeed,
    chapterLabel,
  }

  return (
    <MatinalContext.Provider value={value}>
      {children}
      {ready && (
        <audio
          ref={audio}
          src={`/api/matinal/${ready.id}/${chapter}`}
          preload="metadata"
          onPlay={() => {
            setPlaying(true)
            setActive(true)
          }}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => {
            event.currentTarget.playbackRate = speed
            if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration)
          }}
          onEnded={() => (chapter < chapters.length - 1 ? goTo(chapter + 1, true) : setPlaying(false))}
        />
      )}
    </MatinalContext.Provider>
  )
}
