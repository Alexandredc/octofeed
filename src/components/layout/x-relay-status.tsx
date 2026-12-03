import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n/i18n-provider'
import { relativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { relayNow, useRelayView } from './x-relay'
import type { RelayView } from './x-relay'

export type Freshness = 'fresh' | 'stale' | 'old'

/** X is fresh under half an hour, stale up to six hours, old past that or never synced. */
export function freshness(lastXSyncAt: string | null, now: Date): Freshness {
  if (!lastXSyncAt) return 'old'
  const minutes = (now.getTime() - Date.parse(lastXSyncAt)) / 60_000
  return minutes < 30 ? 'fresh' : minutes < 360 ? 'stale' : 'old'
}

const DOT: Record<Freshness, string> = { fresh: 'bg-status-ok', stale: 'bg-amber-500', old: 'bg-red-500' }

/** Hosted only: how fresh X is, and whether this browser relays it from the Mac's RSSHub. */
export function XRelayStatus({ view: given, now = new Date() }: { view?: RelayView; now?: Date }) {
  const { t, locale } = useI18n()
  const live = useRelayView()
  const view = given ?? live
  if (!view.shown) return null

  const state = freshness(view.lastXSyncAt, now)
  const updated = view.lastXSyncAt ? t('xRelay.updated', { when: relativeTime(view.lastXSyncAt, now, locale) }) : t('xRelay.never')
  const summary = `${t(`xRelay.summary.${state}`)} ${updated}`

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={<PopoverTrigger />}
          aria-label={t('xRelay.label')}
          className="relative inline-flex size-9 items-center justify-center rounded-lg text-[15px] font-semibold text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-open:bg-muted"
        >
          <span aria-hidden="true">𝕏</span>
          <span aria-hidden="true" className={cn('absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-background', DOT[state])} />
        </TooltipTrigger>
        <TooltipContent>{summary}</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="z-50 w-80 max-w-[calc(100vw-32px)] rounded-xl border border-border bg-popover p-4 text-sm text-popover-foreground shadow-md outline-none transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0"
      >
        <PopoverTitle className="flex items-center gap-2 font-semibold">
          <span aria-hidden="true" className={cn('size-2 rounded-full', DOT[state])} />
          {t('xRelay.title')}
        </PopoverTitle>
        <p className="mt-1 text-[13px] text-muted-foreground">{summary}</p>
        <p className="mt-3 text-[13px]">{t(`xRelay.here.${view.here}`)}</p>
        {view.here === 'unreachable' && (
          <code className="mt-2 block rounded-md bg-muted px-2 py-1.5 font-mono text-xs">octofeed relay start</code>
        )}
        <p className="mt-3 text-xs text-muted-foreground">{t('xRelay.how')}</p>
        {view.here !== 'phone' && (
          <Button variant="outline" className="mt-3 h-9 w-full" disabled={view.busy} onClick={() => void relayNow()}>
            <RefreshCw aria-hidden="true" className={cn(view.busy && 'animate-spin')} />
            {view.busy ? t('xRelay.relaying') : t('xRelay.relayNow')}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
