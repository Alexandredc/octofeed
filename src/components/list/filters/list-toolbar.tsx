import { TabsList, TabsTab } from '@ui-sdk/react/tabs'
import { Bookmark, Eraser, EyeOff, Search, Sparkles } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

import { isTypingTarget } from '@/components/session/use-session-keys'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import { clearFilters, countActiveFilters, LIST_TABS } from './list-filters'
import type { ListFilters, ListTab } from './list-filters'

const TAB_ICONS: Partial<Record<ListTab, ReactNode>> = {
  relevant: <Sparkles aria-hidden="true" className="size-3.5" />,
  saved: <Bookmark aria-hidden="true" className="size-3.5" />,
  hidden: <EyeOff aria-hidden="true" className="size-3.5" />,
}

const NARROW = '(max-width: 767px)'

/** Below 768 px the table turns into cards and its filters move to a sheet. */
export function useIsNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const query = window.matchMedia(NARROW)
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches,
    () => false,
  )
}

/** Above the table: the views as tabs with their counts, the active filters and "Clean up the queue". */
export function ListToolbar({
  filters,
  onChange,
  counts,
  roomCounts = counts,
  onCleanQueue,
}: {
  filters: ListFilters
  onChange: (next: ListFilters) => void
  counts: Record<ListTab, number>
  /** Counts without the filters, the most each tab can show: their width is kept so filtering never moves the tabs. */
  roomCounts?: Record<ListTab, number>
  onCleanQueue: () => void
}) {
  const { t } = useI18n()
  const active = countActiveFilters(filters)

  return (
    <div className="flex w-full min-w-0 flex-wrap items-end gap-x-6 border-b border-border max-sm:-mx-4 max-sm:w-[calc(100%+32px)] max-sm:px-4">
      <h1 className="mr-2 mb-2.5 shrink-0 text-[26px] font-bold tracking-[-0.03em]">{t('listUi.toolbar.title')}</h1>
      <TabsList
        aria-label={t('listUi.toolbar.views')}
        className="flex shrink-0 items-end gap-6 max-sm:order-last max-sm:w-full max-sm:overflow-x-auto max-sm:[scrollbar-width:none]"
      >
        {LIST_TABS.map((tab) => {
          const selected = filters.view === tab
          return (
            <TabsTab
              key={tab}
              value={tab}
              className={cn(
                '-mb-px inline-flex shrink-0 items-center gap-1.5 rounded-t-sm border-b-2 pb-2.5 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                selected ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {TAB_ICONS[tab]}
              {t(`listUi.toolbar.tabs.${tab}`)}{' '}
              <span
                data-testid="tab-count"
                className="inline-flex text-xs tabular-nums"
                style={{ minWidth: `calc(${String(Math.max(counts[tab], roomCounts[tab])).length}ch${selected ? ' + 14px' : ''})` }}
              >
                <span
                  className={cn(
                    selected
                      ? 'inline-flex h-5 items-center rounded-full bg-brand-soft px-[7px] font-semibold text-brand-soft-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {counts[tab]}
                </span>
              </span>
            </TabsTab>
          )
        })}
      </TabsList>
      <div className="ml-auto flex shrink-0 items-center gap-3 pb-2">
        {/* Always laid out, hidden while no filter is on: showing it never pushes the toolbar onto a second line. */}
        <span
          aria-hidden={active === 0 || undefined}
          className={cn('min-w-44 text-right text-[13px] whitespace-nowrap text-muted-foreground max-md:hidden', active === 0 && 'invisible')}
        >
          {active > 1 ? t('listUi.toolbar.activeN', { n: active }) : t('listUi.toolbar.activeOne')} ·{' '}
          <button
            type="button"
            disabled={active === 0}
            tabIndex={active === 0 ? -1 : undefined}
            onClick={() => onChange(clearFilters(filters))}
            className="rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {t('listUi.toolbar.clearAll')}
          </button>
        </span>
        <Button variant="outline" className="h-9 gap-2 px-3" onClick={onCleanQueue}>
          <Eraser aria-hidden="true" className="size-[15px]" />
          <span className="max-sm:sr-only">{t('listUi.cleanup.menu')}</span>
        </Button>
      </div>
    </div>
  )
}

/** The title search, in the table's header (or above the cards on a phone). "/" focuses it, Escape clears it. */
export function TitleSearch({ value, onChange, className }: { value: string; onChange: (query: string) => void; className?: string }) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || isTypingTarget(event.target)) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <label
      className={cn(
        'flex h-8 w-full items-center gap-2 rounded-lg border px-2.5 text-muted-foreground transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
        value ? 'border-brand-border bg-brand-soft' : 'border-transparent bg-muted',
        className,
      )}
    >
      <Search aria-hidden="true" className="size-3.5 shrink-0" />
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !value) return
          event.preventDefault()
          onChange('')
        }}
        placeholder={t('listUi.toolbar.titleSearch')}
        aria-label={t('listUi.toolbar.titleSearchLabel')}
        className="min-w-0 flex-1 bg-transparent text-[13px] font-normal tracking-normal text-foreground normal-case outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd aria-hidden="true" className="rounded border border-border bg-background px-1.5 font-mono text-[11px] font-normal">
        /
      </kbd>
    </label>
  )
}
