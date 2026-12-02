import { Check, CheckCheck, Ellipsis, RotateCcw, Search, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

import { CATEGORY_LABEL } from '@/components/items/category'
import { ScoreBadge } from '@/components/items/score-badge'
import { isTypingTarget } from '@/components/session/use-session-keys'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { Meter } from '@ui-sdk/react/meter'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SearchSelect } from '@/components/ui/search-select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ItemAction } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { relativeTime } from '@/lib/format'
import type { ItemView } from '@/lib/item-view'
import { cn } from '@/lib/utils'
import type { ListView } from '@/server/list.server'
import { markItemsRead, recordItemAction } from '@/server/session.functions'
import { ItemPreview } from './item-preview'

type KindFilter = 'all' | 'article' | 'x'
type ReadFilter = 'unread' | 'all'

/** Lowest score the "Relevant" filter keeps: the amber band starts at 50, green at 80. */
export const RELEVANT_MIN_SCORE = 70

export function isRelevant(item: ItemView, inSession: Set<string>): boolean {
  return inSession.has(item.id) || (item.score ?? 0) >= RELEVANT_MIN_SCORE
}

/** Value of the source filter that keeps every source. */
export const ALL_SOURCES = 'all'

export function filterItems(items: ItemView[], query: string, kind: KindFilter, sourceId: string = ALL_SOURCES): ItemView[] {
  const needle = query.trim().toLowerCase()
  return items.filter((item) => {
    if (kind !== 'all' && item.kind !== kind) return false
    if (sourceId !== ALL_SOURCES && item.sourceId !== sourceId) return false
    if (!needle) return true
    return [item.title, item.tldr ?? '', item.sourceName, item.author ?? ''].some((field) => field.toLowerCase().includes(needle))
  })
}

/** The sources that have items in the list, sorted by name. */
export function sourcesOf(items: ItemView[], locale: string): { value: string; label: string }[] {
  const names = new Map<string, string>()
  for (const item of items) if (!names.has(item.sourceId)) names.set(item.sourceId, item.sourceName)
  return [...names]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' }))
}

export function ListScreen({ list }: { list: ListView }) {
  const { t, locale } = useI18n()
  const [items, setItems] = useState(list.items)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [sourceId, setSourceId] = useState<string>(ALL_SOURCES)
  const [readFilter, setReadFilter] = useState<ReadFilter>('unread')
  const [relevantOnly, setRelevantOnly] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [focused, setFocused] = useState(0)
  const rows = useRef<(HTMLTableRowElement | null)[]>([])
  const now = useMemo(() => new Date(), [])
  const inSession = useMemo(() => new Set(list.sessionItemIds), [list.sessionItemIds])

  const visible = useMemo(
    () =>
      filterItems(items, query, kind, sourceId).filter(
        (item) =>
          (readFilter === 'all' || item.action === null) &&
          (!relevantOnly || isRelevant(item, inSession)),
      ),
    [items, query, kind, sourceId, readFilter, relevantOnly, inSession],
  )
  const inScope = useMemo(
    () => filterItems(items, query, kind, sourceId).filter((item) => !relevantOnly || isRelevant(item, inSession)),
    [items, query, kind, sourceId, relevantOnly, inSession],
  )
  const sourceOptions = useMemo(
    () => [{ value: ALL_SOURCES, label: t('listUi.allSources') }, ...sourcesOf(items, locale)],
    [items, locale, t],
  )
  const preview = items.find((item) => item.id === previewId) ?? null
  const keepFocus = useRef(false)
  const [scrolled, setScrolled] = useState(false)

  // The filter bar only gets its edge once the table starts sliding under it.
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  // A row read under the "Unread" filter leaves the table: focus moves to the row that takes its place.
  useEffect(() => {
    if (!keepFocus.current) return
    keepFocus.current = false
    const target = Math.min(focused, visible.length - 1)
    if (target < 0) return
    setFocused(target)
    rows.current[target]?.focus()
  }, [visible, focused])

  function mark(item: ItemView, action: ItemAction | null) {
    if (previewId === null) keepFocus.current = true
    setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, action } : entry)))
    void recordItemAction({ data: { itemId: item.id, action: action ?? 'unread' } }).catch((error: unknown) =>
      console.error('Could not save the action', error),
    )
  }

  function markAllInScope() {
    const ids = new Set(inScope.filter((item) => item.action === null).map((item) => item.id))
    if (ids.size === 0) return
    keepFocus.current = true
    setItems((current) => current.map((entry) => (ids.has(entry.id) ? { ...entry, action: 'skipped' } : entry)))
    void markItemsRead({ data: { itemIds: [...ids] } }).catch((error: unknown) =>
      console.error('Could not mark the items as read', error),
    )
  }

  function toggleRead(item: ItemView) {
    mark(item, item.action ? null : 'summary_enough')
  }

  function open(item: ItemView) {
    window.open(item.url, '_blank', 'noopener,noreferrer')
    mark(item, 'read_full')
  }

  function changeReadFilter(next: ReadFilter) {
    setReadFilter(next)
    setFocused(0)
  }

  function move(to: number) {
    const target = Math.max(0, Math.min(visible.length - 1, to))
    setFocused(target)
    rows.current[target]?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableSectionElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return
    const item = visible[focused]
    if (event.key === 'j' || event.key === 'ArrowDown') move(focused + 1)
    else if (event.key === 'k' || event.key === 'ArrowUp') move(focused - 1)
    else if (event.key === 'Enter' && item) setPreviewId(item.id)
    else if (event.key === 'o' && item) open(item)
    else if (event.key === 'e' && item) toggleRead(item)
    else return
    event.preventDefault()
  }

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-6 sm:px-8">
      <div
        data-stuck={scrolled ? '' : undefined}
        className="sticky top-(--app-header-height,59px) z-[5] -mx-4 mb-3 flex flex-wrap items-center gap-3 border-b border-transparent bg-surface/95 px-4 pt-6 pb-3 backdrop-blur-sm transition-[border-color,box-shadow] sm:-mx-8 sm:px-8 data-stuck:border-border data-stuck:shadow-[0_8px_16px_-12px_rgba(9,9,11,0.18)]"
      >
        <h1 className="text-lg font-semibold tracking-[-0.02em]">{t('session.allItems')}</h1>
        <label className="relative w-full sm:ml-4 sm:w-auto sm:max-w-[320px] sm:min-w-44 sm:flex-1">
          <span className="sr-only">{t('session.search')}</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setFocused(0)
            }}
            placeholder={t('session.searchPh')}
            className="h-9 pl-8"
          />
        </label>
        <SegmentedControl
          aria-label={t('listUi.kindFilter')}
          value={kind}
          onValueChange={(next) => {
            setKind(next)
            setFocused(0)
          }}
          options={[
            { value: 'all', label: t('session.all') },
            { value: 'article', label: t('session.articles') },
            { value: 'x', label: 'X' },
          ]}
        />
        <SearchSelect
          aria-label={t('listUi.sourceFilter')}
          searchLabel={t('listUi.sourceSearch')}
          searchPlaceholder={t('listUi.sourceSearchPh')}
          emptyText={t('listUi.sourceNone')}
          value={sourceId}
          onChange={(next) => {
            setSourceId(next)
            setFocused(0)
          }}
          options={sourceOptions}
          className="w-auto max-w-56 min-w-40"
        />
        <SegmentedControl
          aria-label={t('listUi.readFilter')}
          value={readFilter}
          onValueChange={changeReadFilter}
          options={[
            { value: 'unread', label: t('listUi.unread') },
            { value: 'all', label: t('listUi.everything') },
          ]}
        />
        <Toggle
          pressed={relevantOnly}
          onPressedChange={(pressed) => {
            setRelevantOnly(pressed)
            setFocused(0)
          }}
          title={t('listUi.relevantHint', { min: RELEVANT_MIN_SCORE })}
          className="h-9 px-3 text-sm font-medium"
        >
          <Sparkles aria-hidden="true" />
          {t('listUi.relevantOnly')}
        </Toggle>
        <ReadGauge items={inScope} />
        <MarkAllRead count={inScope.filter((item) => item.action === null).length} onConfirm={markAllInScope} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[860px] border-collapse text-[13px]">
          <thead>
            <tr className="h-9 border-b border-border bg-muted/40 text-left text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              <th scope="col" className="w-7 pl-4">
                <span className="sr-only">{t('listUi.inSessionDot')}</span>
              </th>
              <th scope="col" className="w-14 pr-1 pl-2">{t('listUi.colScore')}</th>
              <th scope="col" className="px-2">{t('session.colTitle')}</th>
              <th scope="col" className="w-48 px-2">{t('listUi.colSource')}</th>
              <th scope="col" className="w-32 px-2">{t('session.colCat')}</th>
              <th scope="col" className="w-16 px-2 text-right">{t('session.colLen')}</th>
              <th scope="col" className="w-28 pr-4 pl-2 text-right">{t('session.colRecv')}</th>
            </tr>
          </thead>
          <tbody onKeyDown={onKeyDown}>
            {visible.map((item, index) => {
              const kindLabel = item.kind === 'x' ? t('listUi.kindX') : t('listUi.kindArticle')
              return (
                <tr
                  key={item.id}
                  ref={(element) => {
                    rows.current[index] = element
                  }}
                  tabIndex={index === focused ? 0 : -1}
                  onFocus={() => setFocused(index)}
                  aria-label={t('listUi.rowLabel', { kind: kindLabel, title: item.title, score: item.score ?? '—' })}
                  className={cn(
                    'group/row h-10 border-b border-[#F4F4F5] outline-none transition-colors last:border-0 hover:bg-muted/40 focus-visible:bg-brand-soft dark:border-border',
                    item.action && 'text-muted-foreground',
                  )}
                >
                  <td className="pl-4">
                    {inSession.has(item.id) && (
                      <Tooltip>
                        <TooltipTrigger
                          render={<span role="img" aria-label={t('listUi.inSessionDot')} />}
                          className="flex size-4 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          <span aria-hidden="true" className="size-[7px] rounded-full bg-primary" />
                        </TooltipTrigger>
                        <TooltipContent>{t('listUi.inSessionDot')}</TooltipContent>
                      </Tooltip>
                    )}
                  </td>
                  <td className={cn('pr-1 pl-2', item.action && 'opacity-60')}>
                    <ScoreBadge score={item.score} breakdown={item.breakdown} variant="chip" />
                  </td>
                  <td className="max-w-0 px-2">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        setFocused(index)
                        setPreviewId(item.id)
                      }}
                      className={cn(
                        'block w-full truncate text-left transition-colors hover:text-primary',
                        item.action ? 'font-normal' : 'font-medium text-foreground',
                      )}
                    >
                      {item.title}
                    </button>
                  </td>
                  <td className="max-w-0 truncate px-2 text-muted-foreground">
                    {item.kind === 'x' ? (
                      <>
                        <span role="img" aria-label={kindLabel} title={kindLabel} className="mr-1.5 font-semibold text-foreground/70">
                          𝕏
                        </span>
                        {item.author ?? item.sourceName}
                      </>
                    ) : (
                      item.sourceName
                    )}
                  </td>
                  <td className="truncate px-2 text-muted-foreground">{item.category ? t(CATEGORY_LABEL[item.category]) : '—'}</td>
                  <td className="px-2 text-right text-xs text-muted-foreground tabular-nums">{t('listUi.minutes', { n: item.readingMinutes })}</td>
                  {/* The read toggle takes the date's place while the row is hovered or focused. */}
                  <td className="relative pr-4 pl-2 text-right text-xs text-muted-foreground tabular-nums">
                    <time
                      dateTime={item.publishedAt}
                      className="transition-opacity group-focus-within/row:opacity-0 group-hover/row:opacity-0 [@media(hover:none)]:opacity-0"
                    >
                      {relativeTime(item.publishedAt, now, locale)}
                    </time>
                    <Button
                      variant="outline"
                      size="sm"
                      tabIndex={-1}
                      aria-label={item.action ? t('listUi.markUnread') : t('listUi.markRead')}
                      title={item.action ? t('listUi.markUnread') : t('listUi.markRead')}
                      onClick={() => toggleRead(item)}
                      className={cn(
                        'absolute inset-y-0 right-2 my-auto bg-card font-semibold opacity-0 shadow-xs transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 dark:bg-card [@media(hover:none)]:opacity-100',
                        item.action
                          ? 'text-muted-foreground'
                          : 'border-brand-border text-brand-soft-foreground hover:bg-brand-soft hover:text-brand-soft-foreground dark:border-brand-border dark:hover:bg-brand-soft [&_svg]:text-primary dark:[&_svg]:text-brand-soft-foreground',
                      )}
                    >
                      {item.action ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
                      {item.action ? t('listUi.markUnreadShort') : t('listUi.markReadShort')}
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="px-4 py-10 text-center text-muted-foreground">
            {items.length === 0
              ? t('listUi.empty')
              : readFilter === 'unread' && !query && items.every((item) => item.action !== null)
                ? t('listUi.allRead')
                : t('listUi.noMatch')}
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-[7px] rounded-full bg-primary" />
          {t('session.inSession')}
        </span>
        <span>{t('listUi.keyHint')}</span>
      </div>

      <ItemPreview
        item={preview}
        now={now}
        onClose={() => {
          setPreviewId(null)
          rows.current[focused]?.focus()
        }}
        onToggleRead={toggleRead}
        onOpenOriginal={open}
      />
    </main>
  )
}

const GAUGE_RADIUS = 8
const GAUGE_LENGTH = 2 * Math.PI * GAUGE_RADIUS

/** Tiny gauge of what is left to read among the items the other filters keep. */
function ReadGauge({ items }: { items: ItemView[] }) {
  const { t } = useI18n()
  const total = items.length
  const unread = items.filter((item) => item.action === null).length
  const read = total - unread
  const percent = total === 0 ? 0 : Math.round((read / total) * 100)

  return (
    <div className="ml-auto flex items-center gap-2 text-[13px] font-medium text-foreground tabular-nums">
      <Meter value={read} min={0} max={Math.max(total, 1)} aria-label={t('listUi.readGauge', { read, total })}>
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 shrink-0 -rotate-90">
          <circle cx="10" cy="10" r={GAUGE_RADIUS} fill="none" strokeWidth="3.5" className="stroke-brand-border" />
          {/* Hidden at 0 %, where the round cap would still draw a dot. */}
          <circle
            cx="10"
            cy="10"
            r={GAUGE_RADIUS}
            fill="none"
            strokeWidth="3.5"
            strokeOpacity={read === 0 ? 0 : 1}
            strokeLinecap="round"
            strokeDasharray={GAUGE_LENGTH}
            strokeDashoffset={GAUGE_LENGTH * (1 - percent / 100)}
            className="stroke-primary transition-[stroke-dashoffset] duration-300"
          />
        </svg>
      </Meter>
      <span>{unread === 1 ? t('listUi.toReadOne') : t('listUi.toRead', { count: unread })}</span>
    </div>
  )
}

/** List actions behind a "⋯" menu; marking everything read asks for confirmation first. */
function MarkAllRead({ count, onConfirm }: { count: number; onConfirm: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  return (
    <>
      <Menu>
        <MenuTrigger
          render={<Button variant="outline" size="icon" className="size-9" aria-label={t('listUi.moreActions')} />}
        >
          <Ellipsis aria-hidden="true" />
        </MenuTrigger>
        <MenuContent className="z-50 min-w-48 rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <MenuItem
            value="mark-all-read"
            disabled={count === 0}
            onSelect={() => setOpen(true)}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted [&_svg]:size-4"
          >
            <CheckCheck aria-hidden="true" />
            {t('listUi.markAllRead')}
          </MenuItem>
        </MenuContent>
      </Menu>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogBackdrop className="fixed inset-0 z-40 bg-black/30 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <AlertDialogContent className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-background p-5 transition-[opacity,scale] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <AlertDialogTitle className="text-base font-semibold">{t('listUi.markAllTitle', { count })}</AlertDialogTitle>
          <AlertDialogDescription className="mt-2 text-sm text-muted-foreground">{t('listUi.markAllText')}</AlertDialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialogClose render={<Button variant="outline" className="h-9 px-3.5" />}>{t('listUi.cancel')}</AlertDialogClose>
            <AlertDialogClose value="confirm" render={<Button className="h-9 px-3.5" onClick={onConfirm} />}>
              {t('listUi.markAllConfirm')}
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
