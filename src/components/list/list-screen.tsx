import { Bookmark, Check, RotateCcw, Sparkles } from 'lucide-react'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

import { CATEGORY_LABEL } from '@/components/items/category'
import { ScoreBadge } from '@/components/items/score-badge'
import { isTypingTarget } from '@/components/session/use-session-keys'
import { Tabs, TabsPanel } from '@ui-sdk/react/tabs'

import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CATEGORY_IDS } from '@/db/types'
import type { ItemAction } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { relativeTime } from '@/lib/format'
import type { ItemView } from '@/lib/item-view'
import { cn } from '@/lib/utils'
import type { ListView } from '@/server/list.server'
import { addTopic, keepFilteredItem } from '@/server/item-summary.functions'
import { recordItemAction, setItemSaved } from '@/server/session.functions'
import { BacklogCleanup } from './backlog-cleanup'
import { ColumnHeader } from './filters/column-header'
import { CategoryFilter, columnBadges, LengthFilter, ReceivedFilter, ScoreFilter, SourceFilter } from './filters/filter-sections'
import { clearFilters, countActiveFilters, DEFAULT_LIST_FILTERS, inView, LIST_TABS, optionCounts, SORT_DIRECTION, viewCounts, visibleItems } from './filters/list-filters'
import type { ListFilters, ListTab, SortKey } from './filters/list-filters'
import { ListToolbar, TitleSearch, useIsNarrow } from './filters/list-toolbar'
import { MobileFilters } from './filters/mobile-filters'
import { ItemPreview } from './item-preview'
import { SwipeToRead } from './swipe-to-read'

export { isRelevant, RELEVANT_MIN_SCORE } from './filters/list-filters'

/** The sources that have items in the list, sorted by name. */
export function sourcesOf(items: ItemView[], locale: string): { value: string; label: string }[] {
  const names = new Map<string, string>()
  for (const item of items) if (!names.has(item.sourceId)) names.set(item.sourceId, item.sourceName)
  return [...names]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' }))
}

export function ListScreen({
  list,
  filters: controlled,
  onFiltersChange,
}: {
  list: ListView
  /** Kept in the URL by the route; held here when the screen is used on its own. */
  filters?: ListFilters
  onFiltersChange?: (next: ListFilters) => void
}) {
  const { t, locale } = useI18n()
  const [items, setItems] = useState(list.items)
  const [topics, setTopics] = useState(list.topics ?? [])
  const router = useRouter()
  // A reload of the list (after a topic was added) brings the items sorted again.
  const [loadedItems, setLoadedItems] = useState(list.items)
  if (loadedItems !== list.items) {
    setLoadedItems(list.items)
    setItems(list.items)
    setTopics(list.topics ?? [])
  }
  const [ownFilters, setOwnFilters] = useState(DEFAULT_LIST_FILTERS)
  const filters = controlled ?? ownFilters
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [cleanupOpen, setCleanupOpen] = useState(false)
  const [focused, setFocused] = useState(0)
  const rows = useRef<(HTMLTableRowElement | null)[]>([])
  const now = useMemo(() => new Date(), [])
  const inSession = useMemo(() => new Set(list.sessionItemIds), [list.sessionItemIds])

  const narrow = useIsNarrow()
  const visible = useMemo(() => visibleItems(items, filters, inSession, now), [items, filters, inSession, now])
  const counts = useMemo(() => viewCounts(items, filters, inSession, now), [items, filters, inSession, now])
  // Filters only lower the counts: the unfiltered ones give each tab the room it can need.
  const roomCounts = useMemo(() => viewCounts(items, clearFilters(filters), inSession, now), [items, filters, inSession, now])
  const sourceOptions = useMemo(() => {
    const counted = optionCounts(items, filters, inSession, 'sources', (item) => item.sourceId, now)
    const kinds = new Map(items.map((item) => [item.sourceId, item.kind] as const))
    return sourcesOf(items, locale).map((source) => ({
      id: source.value,
      label: source.label,
      kind: kinds.get(source.value) ?? 'article',
      count: counted.get(source.value) ?? 0,
    }))
  }, [items, filters, inSession, locale, now])
  const categoryOptions = useMemo(() => {
    const counted = optionCounts(items, filters, inSession, 'categories', (item) => item.category, now)
    return CATEGORY_IDS.map((id) => ({ id, label: t(CATEGORY_LABEL[id]), count: counted.get(id) ?? 0 }))
  }, [items, filters, inSession, t, now])
  const badges = columnBadges(filters, t)
  const sortOf = (key: SortKey) => (filters.sort === key ? SORT_DIRECTION[key] : null)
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


  function applyCleanup(itemIds: string[], undone: boolean) {
    const ids = new Set(itemIds)
    keepFocus.current = true
    setItems((current) => current.map((entry) => (ids.has(entry.id) ? { ...entry, action: undone ? null : 'skipped' } : entry)))
  }

  function filterReason(item: ItemView) {
    const reason = t('listUi.filteredReason', { confidence: Math.round((item.topicConfidence ?? 0) * 100) })
    return item.category ? `${reason} ${t('listUi.filteredCategory', { category: t(CATEGORY_LABEL[item.category]) })}` : reason
  }

  /** The item's category as a topic to add, unless the reader already follows it. */
  function topicToAdd(item: ItemView): string | null {
    if (!item.category) return null
    const label = t(CATEGORY_LABEL[item.category])
    return topics.some((topic) => topic.toLocaleLowerCase() === label.toLocaleLowerCase()) ? null : label
  }

  async function addCategoryTopic(label: string) {
    const pending = toast.loading(t('listUi.topicAdding', { topic: label }))
    try {
      const result = await addTopic({ data: { label } })
      setTopics(result.topics)
      toast.dismiss(pending)
      toast.success(t('listUi.topicAdded', { topic: label }))
      setPreviewId(null)
      await router.invalidate()
    } catch (error) {
      console.error('Could not add the topic', error)
      toast.dismiss(pending)
      toast.error(t('listUi.topicError'))
    }
  }

  function keep(item: ItemView) {
    setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, filtered: false } : entry)))
    void keepFilteredItem({ data: { itemId: item.id } }).catch((error: unknown) => console.error('Could not keep the item', error))
  }

  function writeSaved(itemId: string, savedAt: string | null, previous: string | null) {
    const setSavedAt = (value: string | null) => setItems((current) => current.map((entry) => (entry.id === itemId ? { ...entry, savedAt: value } : entry)))
    if (previewId === null && filters.view === 'saved') keepFocus.current = true
    setSavedAt(savedAt)
    void setItemSaved({ data: { itemId, saved: savedAt !== null, ...(savedAt && { at: savedAt }) } }).catch((error: unknown) => {
      console.error('Could not save the item', error)
      setSavedAt(previous)
      toast.error(t('listUi.saveError'))
    })
  }

  function toggleSaved(item: ItemView) {
    const next = item.savedAt === null ? new Date().toISOString() : null
    writeSaved(item.id, next, item.savedAt)
    // One toast per item: saving it again replaces the previous one, and its undo.
    toast.success(next ? t('listUi.savedToast') : t('listUi.unsavedToast'), {
      id: `saved-${item.id}`,
      action: { label: t('listUi.cleanup.undo'), onAction: () => writeSaved(item.id, item.savedAt, next) },
    })
  }

  function closePreview() {
    setPreviewId(null)
    rows.current[focused]?.focus()
  }

  function toggleRead(item: ItemView) {
    mark(item, item.action ? null : 'summary_enough')
  }

  /** Swiped on a phone: the same toggle, with a toast to take a slip of the thumb back. */
  function swipeRead(item: ItemView) {
    const previous = item.action
    toggleRead(item)
    toast.success(previous ? t('listUi.swipedUnread') : t('listUi.swipedRead'), {
      id: `read-${item.id}`,
      action: { label: t('listUi.cleanup.undo'), onAction: () => mark(item, previous) },
    })
  }

  function open(item: ItemView) {
    window.open(item.url, '_blank', 'noopener,noreferrer')
    mark(item, 'read_full')
  }

  function changeFilters(next: ListFilters) {
    setFocused(0)
    if (onFiltersChange) onFiltersChange(next)
    else setOwnFilters(next)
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
    else if (event.key === 's' && item) toggleSaved(item)
    else return
    event.preventDefault()
  }

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-6 sm:px-8">
      <Tabs value={filters.view} onValueChange={(view) => changeFilters({ ...filters, view: view as ListTab })}>
      <div
        data-stuck={scrolled ? '' : undefined}
        className="sticky top-(--app-header-height,59px) z-[5] -mx-4 mb-4 flex flex-col gap-3 border-b border-transparent bg-surface/95 px-4 pt-6 pb-3 backdrop-blur-sm transition-[border-color,box-shadow] sm:-mx-8 sm:px-8 data-stuck:border-border data-stuck:shadow-[0_8px_16px_-12px_rgba(9,9,11,0.18)]"
      >
        <ListToolbar filters={filters} onChange={changeFilters} counts={counts} roomCounts={roomCounts} onCleanQueue={() => setCleanupOpen(true)} />
        {narrow && (
          <div className="flex items-center gap-2">
            <TitleSearch value={filters.query} onChange={(query) => changeFilters({ ...filters, query })} className="h-11" />
            <MobileFilters filters={filters} onChange={changeFilters} sources={sourceOptions} categories={categoryOptions} shown={visible.length} />
          </div>
        )}
        <BacklogCleanup open={cleanupOpen} onOpenChange={setCleanupOpen} onCleaned={applyCleanup} initialKind={filters.kind} />
      </div>

      {LIST_TABS.map((tab) => (
      <TabsPanel key={tab} value={tab} className="outline-none">
      {tab === filters.view && (
      <div className="rounded-[14px] border border-border bg-card">
      {narrow ? (
        <ul aria-label={t('listUi.toolbar.title')} className="divide-y divide-border">
          {visible.map((item) => (
            <li key={item.id}>
              <SwipeToRead read={item.action !== null} label={item.action ? t('listUi.markUnreadShort') : t('listUi.markReadShort')} onSwipe={() => swipeRead(item)}>
              <button
                type="button"
                onClick={() => setPreviewId(item.id)}
                className={cn('flex w-full items-start gap-3 px-4 py-3 text-left outline-none focus-visible:bg-brand-soft', item.action && 'text-muted-foreground')}
              >
                <ScoreBadge score={item.score} breakdown={item.breakdown} variant="chip" />
                <span className="min-w-0 flex-1">
                  <span className={cn('line-clamp-2 text-sm', !item.action && 'font-medium text-foreground')}>{item.title}</span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {[item.kind === 'x' ? (item.author ?? item.sourceName) : item.sourceName, item.category ? t(CATEGORY_LABEL[item.category]) : null, t('listUi.minutes', { n: item.readingMinutes }), relativeTime(item.publishedAt, now, locale)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
              </SwipeToRead>
            </li>
          ))}
        </ul>
      ) : (
      <div className="overflow-x-auto rounded-t-[14px]">
        <table className="w-full min-w-[860px] border-collapse text-[13px]">
          <thead>
            <tr className="h-12 border-b border-border bg-muted/30 text-left">
              <th scope="col" className="w-7 pl-4">
                <span className="sr-only">{t('listUi.inSessionDot')}</span>
              </th>
              <ColumnHeader label={t('listUi.toolbar.cols.score')} className="w-[92px] pl-2" sortable sort={sortOf('score')} badge={badges.score}>
                <ScoreFilter filters={filters} onChange={changeFilters} />
              </ColumnHeader>
              <th scope="col" className="px-2 font-normal">
                <TitleSearch value={filters.query} onChange={(query) => changeFilters({ ...filters, query })} className="max-w-[360px]" />
              </th>
              <ColumnHeader label={t('listUi.toolbar.cols.source')} className="w-[190px]" badge={badges.source}>
                <SourceFilter filters={filters} onChange={changeFilters} sources={sourceOptions} />
              </ColumnHeader>
              <ColumnHeader label={t('listUi.toolbar.cols.category')} className="w-[170px]" badge={badges.category}>
                <CategoryFilter filters={filters} onChange={changeFilters} categories={categoryOptions} />
              </ColumnHeader>
              <ColumnHeader label={t('listUi.toolbar.cols.length')} className="w-[104px]" align="end" sortable sort={sortOf('length')} badge={badges.length}>
                <LengthFilter filters={filters} onChange={changeFilters} />
              </ColumnHeader>
              <ColumnHeader label={t('listUi.toolbar.cols.received')} className="w-[118px] pr-4" align="end" sortable sort={sortOf('recent')} badge={badges.received}>
                <ReceivedFilter filters={filters} onChange={changeFilters} />
              </ColumnHeader>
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
                  onClick={(event) => {
                    // The whole row opens the item, except its own controls, a popover opened from it, or a text selection.
                    const target = event.target as Element
                    if (!event.currentTarget.contains(target) || target.closest('button, a, input, label')) return
                    if (window.getSelection()?.toString()) return
                    setFocused(index)
                    setPreviewId(item.id)
                  }}
                  aria-label={t('listUi.rowLabel', { kind: kindLabel, title: item.title, score: item.score ?? '—' })}
                  className={cn(
                    'group/row h-11 cursor-pointer border-b border-[#F4F4F5] outline-none transition-colors last:border-0 hover:bg-muted/40 focus-visible:bg-brand-soft dark:border-border',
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
                    <div className="flex min-w-0 items-center gap-1.5">
                    <SummaryMark summarized={item.summarized} />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        setFocused(index)
                        setPreviewId(item.id)
                      }}
                      className={cn(
                        'block min-w-0 flex-1 truncate text-left transition-colors hover:text-primary',
                        item.action ? 'font-normal' : 'font-medium text-foreground',
                      )}
                    >
                      {item.title}
                    </button>
                    <SaveToggle item={item} onToggle={() => toggleSaved(item)} />
                    </div>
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
                  <td className="truncate px-2 text-muted-foreground" title={item.filtered ? filterReason(item) : undefined}>
                    {item.filtered
                      ? item.category
                        ? t('listUi.offTopicCategory', { category: t(CATEGORY_LABEL[item.category]) })
                        : t('listUi.offTopic')
                      : item.category
                        ? t(CATEGORY_LABEL[item.category])
                        : '—'}
                  </td>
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
      </div>
      )}
        {visible.length === 0 && (
          <p className="px-4 py-10 text-center text-muted-foreground">
            {items.length === 0
              ? t('listUi.empty')
              : filters.view === 'saved' && countActiveFilters(filters) === 0
                ? t('listUi.savedEmpty')
              : countActiveFilters(filters) === 0 && filters.view === 'toRead' && items.every((item) => item.action !== null || item.filtered)
                ? t('listUi.allRead')
                : t('listUi.noMatch')}
            {countActiveFilters(filters) > 0 && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => changeFilters(clearFilters(filters))}
                  className="rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {t('listUi.toolbar.clearFilters')}
                </button>
              </>
            )}
          </p>
        )}
        <div className="flex h-11 items-center gap-4 border-t border-border px-4 text-[13px] text-muted-foreground">
          <span>{t('listUi.toolbar.footer', { shown: visible.length, total: items.filter((item) => inView(item, filters.view, inSession)).length })}</span>
          <span className="ml-auto max-md:hidden">{t('listUi.toolbar.footerHint')}</span>
        </div>
      </div>
      )}
      </TabsPanel>
      ))}
      </Tabs>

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
        onClose={closePreview}
        onToggleRead={(item) => {
          // Marked as read from the preview: done with it, back to the list.
          if (!item.action) closePreview()
          toggleRead(item)
        }}
        onToggleSaved={toggleSaved}
        onOpenOriginal={open}
        onKeep={keep}
        onSummarized={(view) =>
          setItems((current) => current.map((entry) => (entry.id === view.id ? { ...entry, title: view.title, tldr: view.tldr, summarized: true } : entry)))
        }
        filterReason={preview?.filtered ? filterReason(preview) : null}
        topicToAdd={preview?.filtered ? topicToAdd(preview) : null}
        onAddTopic={(label) => void addCategoryTopic(label)}
      />
    </main>
  )
}



/** The row's bookmark: always shown once saved, otherwise while the row is hovered or focused. */
function SaveToggle({ item, onToggle }: { item: ItemView; onToggle: () => void }) {
  const { t } = useI18n()
  const saved = item.savedAt !== null
  const label = saved ? t('listUi.unsave') : t('listUi.save')
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-md outline-none transition-[opacity,colors] hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
        saved
          ? 'text-primary'
          : 'text-muted-foreground opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100',
      )}
    >
      <Bookmark aria-hidden="true" className={cn('size-3.5', saved && 'fill-current')} />
    </button>
  )
}

/** Whether the AI summary is ready, or will be written when the item is opened. */
function SummaryMark({ summarized }: { summarized: boolean }) {
  const { t } = useI18n()
  const label = summarized ? t('listUi.summaryReady') : t('listUi.summaryLater')
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span role="img" aria-label={label} />}
        className="flex size-4 shrink-0 items-center justify-center rounded outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Sparkles aria-hidden="true" className={cn('size-3.5', summarized ? 'text-primary' : 'text-muted-foreground/35')} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

