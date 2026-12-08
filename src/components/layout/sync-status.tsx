import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { Link, useRouter } from '@tanstack/react-router'
import { RefreshCw, Rss } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { relativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui/toaster'
import type { FeedGroup, SyncHealth } from '@/server/sync-status.server'
import { DEFAULT_SYNC_DEPS, refreshOverview, startSync, useSyncState } from './sync-run'
import type { SyncDeps } from './sync-run'
import { useRelayView } from './x-relay'

const REFRESH_MS = 2 * 60_000
const MAX_PROBLEMS = 4

const DOT: Record<SyncHealth, string> = { ok: 'bg-status-ok', late: 'bg-amber-500', error: 'bg-status-error' }

function usePolledOverview(deps: SyncDeps) {
  useEffect(() => {
    void refreshOverview(deps)
    const tick = () => {
      if (document.visibilityState === 'visible') void refreshOverview(deps)
    }
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [deps])
}

function GroupBlock({ icon, title, group, now }: { icon: ReactNode; title: string; group: FeedGroup; now: Date }) {
  const { t, locale } = useI18n()
  const hidden = group.problems.length - MAX_PROBLEMS
  return (
    <section className="py-3">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="flex size-5 items-center justify-center text-muted-foreground">
          {icon}
        </span>
        <h3 className="flex-1 text-[13px] font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {group.total === 0 ? t('syncStatus.noSource') : t('syncStatus.upToDate', { ok: group.upToDate, total: group.total })}
        </span>
      </div>
      {group.total > 0 && (
        <p className="mt-1 pl-7 text-xs text-muted-foreground">
          {group.lastSyncAt ? t('syncStatus.lastSync', { when: relativeTime(group.lastSyncAt, now, locale) }) : t('syncStatus.neverSynced')}
        </p>
      )}
      {group.problems.length > 0 && (
        <ul className="mt-2 space-y-1.5 pl-7">
          {group.problems.slice(0, MAX_PROBLEMS).map((problem) => (
            <li key={problem.id} className="text-xs">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', DOT[problem.health])} />
                <span className="truncate font-medium">{problem.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  ·{' '}
                  {problem.health === 'error'
                    ? t('syncStatus.inError')
                    : problem.lastSyncAt
                      ? t('syncStatus.late', { when: relativeTime(problem.lastSyncAt, now, locale) })
                      : t('syncStatus.neverSynced')}
                </span>
              </span>
              {problem.error && <span className="mt-0.5 block truncate pl-3 text-muted-foreground">{problem.error}</span>}
            </li>
          ))}
          {hidden > 0 && <li className="text-xs text-muted-foreground">{t('syncStatus.more', { n: hidden })}</li>}
        </ul>
      )}
    </section>
  )
}

/** Header indicator: how fresh the RSS feeds and X are, on hover or press, with a manual sync. */
export function SyncStatus({ deps = DEFAULT_SYNC_DEPS, now: fixedNow }: { deps?: SyncDeps; now?: Date }) {
  const { t } = useI18n()
  usePolledOverview(deps)
  const { overview, syncing } = useSyncState()
  const relay = useRelayView()
  const router = useRouter()

  if (!overview || overview.health === 'empty') return null
  const now = fixedNow ?? new Date()
  const summary = t(`syncStatus.summary.${overview.health}`)
  const busy = syncing || relay.busy

  function syncNow() {
    startSync((report) => {
      if (!report) toast(t('syncStatus.failed'))
      else if (report.errors > 0) toast(t('syncStatus.doneWithErrors', { added: report.added, errors: report.errors }))
      else toast(t('syncStatus.done', { added: report.added }))
      // The screen shows the new items without a page reload.
      if (report) void router.invalidate()
    }, deps)
  }

  return (
    <Popover openOnHover delay={150} closeDelay={200}>
      <PopoverTrigger
        aria-label={`${t('syncStatus.label')} · ${summary}`}
        className="relative inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-open:bg-muted"
      >
        <RefreshCw aria-hidden="true" className={cn('size-[18px]', busy && 'animate-spin')} />
        <span aria-hidden="true" className={cn('absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-background', DOT[overview.health])} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="z-50 w-80 max-w-[calc(100vw-32px)] rounded-xl border border-border bg-popover p-4 text-sm text-popover-foreground shadow-md outline-none transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0"
      >
        <PopoverTitle className="flex items-center gap-2 font-semibold">
          <span aria-hidden="true" className={cn('size-2 rounded-full', DOT[overview.health])} />
          {t('syncStatus.title')}
        </PopoverTitle>
        <p className="mt-1 text-[13px] text-muted-foreground">{summary}</p>

        <div className="mt-2 divide-y divide-border border-y border-border">
          <GroupBlock icon={<Rss className="size-4" />} title={t('syncStatus.rss')} group={overview.rss} now={now} />
          <div>
            <GroupBlock icon={<span className="text-[13px] font-semibold">𝕏</span>} title={t('syncStatus.x')} group={overview.x} now={now} />
            {overview.relayed && overview.x.total > 0 && (
              <div className="-mt-1 pb-3 pl-7 text-xs text-muted-foreground">
                <p>{t(`xRelay.here.${relay.here}`)}</p>
                {relay.here === 'unreachable' && (
                  <code className="mt-1.5 block rounded-md bg-muted px-2 py-1 font-mono text-foreground">octofeed relay start</code>
                )}
              </div>
            )}
          </div>
        </div>

        <Button variant="outline" className="mt-3 h-9 w-full" disabled={busy} onClick={syncNow}>
          <RefreshCw aria-hidden="true" className={cn(busy && 'animate-spin')} />
          {busy ? t('syncStatus.syncing') : t('syncStatus.syncNow')}
        </Button>
        <p role="status" className={cn('text-xs text-muted-foreground', syncing && 'mt-2')}>
          {syncing ? t('syncStatus.background') : ''}
        </p>
        <Link to="/settings" search={{ section: 'sources' }} className="mt-2 inline-block text-xs font-medium text-primary hover:underline">
          {t('syncStatus.manage')}
        </Link>
      </PopoverContent>
    </Popover>
  )
}
