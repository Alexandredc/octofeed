import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode, TouchEvent } from 'react'

import { LogoMark } from '@/components/brand/logo-mark'
import { Button, buttonVariants } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import type { ItemAction } from '@/db/types'
import type { ItemView, SessionView } from '@/lib/item-view'
import { cn } from '@/lib/utils'
import { finishSession, recordItemAction } from '@/server/session.functions'
import { TrialReviews } from '@/components/settings/trial-reviews'
import { ArticleCard } from './article-card'
import { RebuildSessionButton } from './rebuild-session-button'
import { EndOfSession } from './end-of-session/end-of-session'
import { SessionProgress } from './session-progress'
import { useSessionKeys } from './use-session-keys'
import type { SessionKey } from './use-session-keys'
import { XCard } from './x-card'

/** Time on a card counts at most this long, so an idle tab does not inflate the stats. */
const MAX_SECONDS_PER_CARD = 600

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="ml-1.5 hidden rounded border border-border bg-muted px-1.5 font-mono text-[11px] font-medium text-muted-foreground sm:inline">
      {children}
    </kbd>
  )
}

export function SessionScreen({ session, lengthControl }: { session: SessionView; lengthControl?: ReactNode }) {
  const { t } = useI18n()
  const [items, setItems] = useState<ItemView[]>(session.items)
  const firstOpen = items.findIndex((item) => item.action === null)
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen)
  const [finished, setFinished] = useState(session.completedAt !== null)
  const cardStartedAt = useRef(Date.now())
  const activeSeconds = useRef(0)
  const nextButton = useRef<HTMLButtonElement>(null)
  const touchStart = useRef<number | null>(null)
  const now = useMemo(() => new Date(), [])

  const current = items[index]

  useEffect(() => {
    cardStartedAt.current = Date.now()
    if (!finished) nextButton.current?.focus({ preventScroll: true })
  }, [index, finished])

  function secondsOnCard(): number {
    const seconds = Math.min(MAX_SECONDS_PER_CARD, Math.round((Date.now() - cardStartedAt.current) / 1000))
    cardStartedAt.current = Date.now()
    activeSeconds.current += seconds
    return seconds
  }

  function record(item: ItemView, action: ItemAction | 'opened', seconds: number) {
    if (action !== 'opened') {
      setItems((list) => list.map((entry) => (entry.id === item.id ? { ...entry, action } : entry)))
    }
    void recordItemAction({
      data: { itemId: item.id, action, sessionId: session.id, rank: items.indexOf(item) + 1, seconds },
    }).catch((error: unknown) => console.error('Could not save the action', error))
  }

  function goTo(target: number) {
    if (target < 0 || target >= items.length) return
    secondsOnCard()
    setIndex(target)
  }

  function finish() {
    setFinished(true)
    void finishSession({ data: { sessionId: session.id, activeSeconds: activeSeconds.current } }).catch(
      (error: unknown) => console.error('Could not close the session', error),
    )
  }

  /** Moves on; an item left without any action counts as skipped. */
  function advance(action?: ItemAction) {
    if (!current) return
    const seconds = secondsOnCard()
    if (action) record(current, action, seconds)
    else if (current.action === null) record(current, 'skipped', seconds)
    if (index === items.length - 1) finish()
    else setIndex(index + 1)
  }

  function openOriginal() {
    if (!current) return
    window.open(current.url, '_blank', 'noopener,noreferrer')
    record(current, 'read_full', 0)
  }

  useSessionKeys((key: SessionKey) => {
    if (key === 'previous') goTo(index - 1)
    if (key === 'next') advance()
    if (key === 'summary') advance('summary_enough')
    if (key === 'save') advance('saved')
    if (key === 'open') openOriginal()
  }, !finished && items.length > 0)

  const minutes = session.minutes as 15 | 30 | 60

  if (items.length === 0) {
    const analysing = session.pendingAnalysisCount > 0
    return (
      <EmptyState title={t('sessionUi.emptyTitle')}>
        <p className="mt-2 text-muted-foreground">
          {analysing ? t('sessionUi.emptyPending', { count: session.pendingAnalysisCount }) : t('sessionUi.emptyHint')}
        </p>
        <div className="mt-6 flex flex-wrap items-start justify-center gap-2">
          <RebuildSessionButton minutes={minutes} variant={analysing ? 'default' : 'outline'} />
          <Link
            to="/settings"
            search={{ section: 'sources' }}
            className={cn(buttonVariants({ variant: analysing ? 'outline' : 'default' }), 'h-10 px-4')}
          >
            {t('sessionUi.addSources')}
          </Link>
        </div>
      </EmptyState>
    )
  }

  if (finished || !current) {
    return (
      <EndOfSession
        date={now}
        minutes={session.minutes}
        items={items}
        streakDays={session.streakBeforeToday + 1}
        onReplay={() => {
          setFinished(false)
          setIndex(0)
        }}
        extra={session.waitingCount > 0 ? <RebuildSessionButton minutes={minutes} variant="ghost" className="h-11 px-4" /> : undefined}
      />
    )
  }

  const spent = items.slice(0, index).reduce((sum, item) => sum + item.readingMinutes, 0)
  const isLast = index === items.length - 1
  const rankerLabel = t(`ranking.names.${session.ranker}`)
  const notice = session.demo && session.requestedRanker !== session.ranker
    ? t('ranking.demo')
    : session.fellBackToRules
      ? t('ranking.fellBack', { ranker: t(`ranking.names.${session.requestedRanker}`) })
      : null

  function onTouchEnd(event: TouchEvent) {
    const start = touchStart.current
    touchStart.current = null
    const end = event.changedTouches[0]?.clientX
    if (start === null || end === undefined) return
    const delta = end - start
    if (Math.abs(delta) < 60) return
    if (delta < 0) advance()
    else goTo(index - 1)
  }

  return (
    <main className="mx-auto max-w-[1280px] px-4 pt-5 pb-28 sm:px-8 sm:pb-12">
      <div className="mx-auto max-w-[820px]">
        <div className="mb-4 empty:hidden">
          <TrialReviews />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
          <p className="flex flex-wrap items-center gap-2">
            {lengthControl}
            <span className="rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-soft-foreground">
              {rankerLabel}
            </span>
            {t('sessionUi.info', { count: items.length, minutes: session.minutes })}
            {notice && <span className="text-xs">· {notice}</span>}
          </p>
          <p className="flex items-center gap-2 tabular-nums">
            {t('sessionUi.progress', { current: index + 1, total: items.length, spent, minutes: session.minutes })}
            <RebuildSessionButton minutes={minutes} variant="ghost" className="h-8 px-2 text-[13px]" />
          </p>
        </div>

        <div className="mt-3">
          <SessionProgress items={items} current={index} onSelect={goTo} />
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          {t('sessionUi.why', { n: index + 1 })} · {session.reasons[current.id]}
          {current.action && (
            <span className="ml-2 inline-flex items-center gap-1 font-medium text-foreground">
              <Check className="size-3.5" aria-hidden="true" />
              {t('sessionUi.handled')}
            </span>
          )}
        </p>

        <div
          className="mt-3"
          onTouchStart={(event) => {
            touchStart.current = event.touches[0]?.clientX ?? null
          }}
          onTouchEnd={onTouchEnd}
        >
          {current.kind === 'x' ? <XCard item={current} now={now} /> : <ArticleCard item={current} now={now} />}
        </div>

        {/* Desktop and tablet actions */}
        <div className="mt-5 hidden flex-wrap items-center gap-2 sm:flex">
          <Button variant="outline" size="icon-lg" aria-label={t('session.prevAria')} disabled={index === 0} onClick={() => goTo(index - 1)} className="size-11">
            <ArrowLeft aria-hidden="true" />
          </Button>
          <Button variant="outline" className="h-11 px-3.5" onClick={() => advance('summary_enough')}>
            {t('session.summaryEnough')}
            <Kbd>e</Kbd>
          </Button>
          <Button variant="outline" className="h-11 px-3.5" onClick={() => advance('saved')}>
            <Bookmark aria-hidden="true" />
            {t('session.save')}
            <Kbd>s</Kbd>
          </Button>
          <Button variant="outline" className="h-11 px-3.5" onClick={openOriginal}>
            {current.kind === 'x' ? t('session.openX') : t('sessionUi.openOriginal')}
            <ArrowUpRight aria-hidden="true" />
            <Kbd>o</Kbd>
          </Button>
          <Button
            ref={nextButton}
            aria-label={isLast ? t('session.finish') : t('session.nextAria')}
            onClick={() => advance()}
            className="ml-auto h-[52px] px-6 text-base font-semibold shadow-[0_4px_14px_rgba(29,78,216,0.25)]"
          >
            {isLast ? t('session.finish') : t('session.next')}
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
        <p className="mt-3 hidden text-right text-xs text-muted-foreground sm:block">{t('sessionUi.keyHints')}</p>
      </div>

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t border-border bg-background px-4 py-2 sm:hidden">
        <Button variant="outline" aria-label={t('session.prevAria')} disabled={index === 0} onClick={() => goTo(index - 1)} className="size-12">
          <ArrowLeft aria-hidden="true" />
        </Button>
        <Button variant="outline" className="h-12 flex-1" onClick={() => advance('summary_enough')}>
          {t('session.summaryEnough')}
        </Button>
        <Button onClick={() => advance()} className={cn('h-12 flex-1 text-base font-semibold')}>
          {isLast ? t('session.finish') : t('session.next')}
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </main>
  )
}

function EmptyState({ title, art, children }: { title: string; art?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      {art ?? (
        <span className="flex size-16 items-center justify-center rounded-2xl bg-logo-navy">
          <LogoMark size={44} />
        </span>
      )}
      <h1 className={cn('text-2xl font-semibold tracking-[-0.025em]', art ? 'mt-4' : 'mt-6')}>{title}</h1>
      {children}
    </main>
  )
}
