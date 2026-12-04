import { useRouter } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Plus, RefreshCw, Search, Trash2, Upload } from 'lucide-react'
import { Fragment, useMemo, useRef, useState } from 'react'

import { CATEGORY_LABEL } from '@/components/items/category'
import { SourceIcon } from '@/components/session/article-card'
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Switch } from '@/components/ui/switch'
import type { ProfileRow } from '@/db/schema'
import type { SourceType, SyncStatus } from '@/db/types'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/i18n/i18n-provider'
import { downloadText } from '@/lib/download'
import { shortDate } from '@/lib/format'
import { scoreTier } from '@/lib/score'
import { cn } from '@/lib/utils'
import {
  changeSource,
  createSource,
  detectSource,
  exportOpml,
  importOpml,
  removeSource,
  syncAll,
  syncSourceNow,
} from '@/server/settings.functions'
import type { SourceSummary } from '@/server/settings.server'
import { Field, Section } from './fields'
import { FREQUENCIES, SourceDetail } from './source-detail'
import { RsshubSetup } from './rsshub-setup'
import { FIRST_DIRECTION, sortSources, sourcePace } from './source-sort'
import type { Sort, SortKey } from './source-sort'
import { SourceSuggestions } from './source-suggestions'
import { TrialReviews } from './trial-reviews'
import { XHomeButton } from './x-home-button'
import { X_HOME_URL } from '@/server/ingest/x-source'
import type { ProfileUpdate } from './use-profile'

export type SourcePatch = Parameters<typeof changeSource>[0]['data']['patch']

const STATUS_DOT: Record<SyncStatus, string> = {
  ok: 'bg-status-ok',
  slow: 'bg-status-slow',
  error: 'bg-status-error',
  off: 'bg-status-off',
}

type Tab = 'all' | 'rss' | 'x'

function AddSourcePanel({ onAdded, onCancel }: { onAdded: (message: string) => void; onCancel: () => void }) {
  const { t } = useI18n()
  const [url, setUrl] = useState('')
  const [found, setFound] = useState<{ type: 'rss' | 'x'; name: string; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [frequency, setFrequency] = useState('60')
  const [weight, setWeight] = useState<'reduce' | 'normal' | 'boost'>('normal')

  async function detect() {
    setBusy(true)
    setError(null)
    setFound(null)
    try {
      const result = await detectSource({ data: { url } })
      setFound(result)
      if (result.type === 'x') setFrequency('15')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    if (!found) return
    setBusy(true)
    try {
      const result = await createSource({ data: { ...found, syncEveryMinutes: Number(frequency), weight } })
      onAdded(result.created ? t('settingsUi.sources.added') : t('settingsUi.sources.exists'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-brand-border bg-brand-soft/40 p-4">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void detect()
        }}
      >
        <Field label={t('settingsUi.sources.urlLabel')} hint={t('settingsUi.sources.aiCategoriesHint')} className="min-w-[240px] flex-1">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={t('settingsUi.sources.urlPh')}
              className="h-9"
              autoFocus
            />
          )}
        </Field>
        <Button type="submit" variant="outline" className="mb-5 h-9" disabled={busy || !url.trim()}>
          {busy && !found ? t('settingsUi.sources.detecting') : t('settingsUi.sources.detect')}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-[13px] text-[#B91C1C] dark:text-red-400">
          {error}
        </p>
      )}
      {found && (
        <div className="flex flex-wrap items-end gap-3">
          <p role="status" className="w-full text-[13px]">
            {t('settingsUi.sources.detected', { name: found.name })} · <span className="font-mono text-xs">{found.url}</span>
          </p>
          <Field label={t('settingsUi.sources.frequency')} className="w-32">
            {({ id }) => (
              <Select
                id={id}
                value={frequency}
                onChange={setFrequency}
                options={FREQUENCIES.map((minutes) => ({ value: String(minutes), label: t(`settingsUi.sources.frequencies.${minutes}`) }))}
              />
            )}
          </Field>
          <Field label={t('settingsUi.sources.weightLabel')} className="w-32">
            {({ id }) => (
              <Select
                id={id}
                value={weight}
                onChange={setWeight}
                options={(['reduce', 'normal', 'boost'] as const).map((value) => ({ value, label: t(`settings.weight.${value}`) }))}
              />
            )}
          </Field>
          <Button className="h-9" disabled={busy} onClick={() => void add()}>
            {t('settingsUi.sources.add')}
          </Button>
        </div>
      )}
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('settingsUi.sources.cancel')}
      </Button>
    </div>
  )
}

const SCORE_BADGE = {
  high: 'bg-score-high-bg text-score-high-fg',
  mid: 'bg-score-mid-bg text-score-mid-fg',
  low: 'bg-score-low-bg text-score-low-fg',
}

/** Average Jev score of the last 30 days, in the score badge colours (green from 80, amber from 50, grey below). */
function SourceScore({ score }: { score: number | null }) {
  const { t } = useI18n()
  const label = score === null ? t('settingsUi.sources.scoreNone') : t('settingsUi.sources.scoreTitle', { score })
  return (
    <span className="flex w-20 justify-end">
      <span
        role="img"
        title={label}
        aria-label={label}
        className={cn(
          'inline-flex h-[22px] min-w-8 items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums',
          score === null ? 'border border-dashed border-border font-normal text-muted-foreground' : SCORE_BADGE[scoreTier(score)],
        )}
      >
        {score ?? '–'}
      </span>
    </span>
  )
}

function SourcePace({ items }: { items: number }) {
  const { t } = useI18n()
  const pace = sourcePace(items)
  const label = t('settingsUi.sources.paceTitle', { n: items })
  return (
    <span title={label} aria-label={label} className="w-20 text-right whitespace-nowrap text-muted-foreground tabular-nums">
      {pace.unit === 'rare' ? t('settingsUi.sources.pace.rare') : t(`settingsUi.sources.pace.${pace.unit}`, { n: pace.n })}
    </span>
  )
}

function SortHeader({ column, sort, onSort, className, children }: { column: SortKey; sort: Sort; onSort: (sort: Sort) => void; className?: string; children: string }) {
  const { t } = useI18n()
  const active = sort.key === column
  const Icon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      onClick={() =>
        onSort(active ? { key: column, direction: sort.direction === 'asc' ? 'desc' : 'asc' } : { key: column, direction: FIRST_DIRECTION[column] })
      }
      className={cn(
        'flex items-center gap-1 rounded uppercase outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        active && 'text-foreground',
        className,
      )}
    >
      {children}
      <Icon aria-hidden="true" className={cn('size-3 shrink-0', !active && 'opacity-50')} />
      <span className="sr-only">{active ? t(`settingsUi.sources.sorted.${sort.direction}`) : t('settingsUi.sources.sortable')}</span>
    </button>
  )
}

export function SourcesSection({
  sources,
  profile,
  save,
}: {
  sources: SourceSummary[]
  profile: ProfileRow
  save: (patch: ProfileUpdate) => Promise<void>
}) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const [list, setList] = useState(sources)
  // Fresh loader data replaces the local list without remounting, so the open tab and the
  // suggestions being decided stay as they are.
  const [loaded, setLoaded] = useState(sources)
  if (sources !== loaded) {
    setLoaded(sources)
    setList(sources)
  }
  const [suggestionCount, setSuggestionCount] = useState(0)

  async function deleteOne(source: SourceSummary) {
    try {
      await removeSource({ data: { id: source.id } })
      setList((current) => current.filter((entry) => entry.id !== source.id))
      setOpenId((current) => (current === source.id ? null : current))
    } catch (error) {
      console.error('Could not delete the source', error)
      window.alert(t('settingsUi.sources.deleteError'))
    }
  }

  async function confirmAndDelete(source: SourceSummary) {
    if (window.confirm(t('settingsUi.sources.deleteConfirm', { name: source.name }))) await deleteOne(source)
  }
  const [filter, setFilter] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [sort, setSort] = useState<Sort>({ key: 'name', direction: 'asc' })
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const active = list.filter((source) => source.active).length
  const errors = list.filter((source) => source.status === 'error').length
  const lastSync = list.map((source) => source.lastSyncAt).filter(Boolean).sort().at(-1)

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    return list.filter(
      (source) =>
        (tab === 'all' || source.type === tab) &&
        (!needle || source.name.toLowerCase().includes(needle) || source.url.toLowerCase().includes(needle)),
    )
  }, [list, filter, tab])

  async function refresh() {
    await router.invalidate()
  }

  function patchSource(id: string, patch: SourcePatch) {
    setList((current) =>
      current.map((source) =>
        source.id === id
          ? { ...source, ...patch, status: patch.active === undefined ? source.status : patch.active ? 'ok' : 'off' }
          : source,
      ),
    )
    void changeSource({ data: { id, patch } }).catch((error: unknown) => console.error('Could not update the source', error))
  }

  async function onImport(file: File) {
    const result = await importOpml({ data: { opml: await file.text() } })
    setMessage(t('settingsUi.sources.importDone', { count: result.created }))
    await refresh()
  }

  const groups: SourceType[] = ['rss', 'x', 'newsletter']

  return (
    <div className="space-y-5">
      <Section title={t('settings.sections.sources')}>
        <TrialReviews onDecided={() => void refresh()} />
        <Tabs defaultValue="mine">
          <TabsList
            aria-label={t('discovery.tabsLabel')}
            className="relative flex gap-1 border-b border-border"
          >
            <TabsTab value="mine" className={TAB_CLASS}>
              {t('discovery.tabMine')}
            </TabsTab>
            <TabsTab value="discover" className={TAB_CLASS}>
              {t('discovery.tabDiscover')}
              {suggestionCount > 0 && (
                <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-soft-foreground">
                  {suggestionCount}
                </span>
              )}
            </TabsTab>
            <TabsIndicator className="absolute bottom-[-1px] left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-primary transition-[left,width] duration-200 not-data-visible:hidden" />
          </TabsList>
          <TabsPanel value="mine" className="mt-5 space-y-5 outline-none">
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-[13px] text-muted-foreground">
                {t('settingsUi.sources.summary', { active, total: list.length, errors })} ·{' '}
                {lastSync ? t('settingsUi.sources.lastSync', { time: shortDate(lastSync, locale) }) : t('settingsUi.sources.never')}
              </p>
              <input
                ref={fileInput}
                type="file"
                accept=".opml,.xml,text/xml"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void onImport(file)
                  event.target.value = ''
                }}
              />
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                <Upload aria-hidden="true" />
                {t('settings.importOpml')}
              </Button>
              <Button variant="outline" size="sm" onClick={async () => downloadText('octofeed-sources.opml', await exportOpml(), 'text/x-opml')}>
                <Download aria-hidden="true" />
                {t('settings.exportOpml')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true)
                  const report = await syncAll()
                  setMessage(t('settingsUi.sources.syncResult', { added: report.added, analyzed: report.analyzed }))
                  setSyncing(false)
                  await refresh()
                }}
              >
                <RefreshCw aria-hidden="true" className={syncing ? 'animate-spin' : undefined} />
                {t('settingsUi.sources.syncAll')}
              </Button>
              <Button size="sm" onClick={() => setAdding(true)} disabled={adding}>
                <Plus aria-hidden="true" />
                {t('settings.addSource')}
              </Button>
            </div>
            {message && (
              <p role="status" className="text-[13px] text-muted-foreground">
                {message}
              </p>
            )}

            {adding && (
              <AddSourcePanel
                onCancel={() => setAdding(false)}
                onAdded={async (text) => {
                  setAdding(false)
                  setMessage(text)
                  await refresh()
                }}
              />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative w-full max-w-xs">
                <span className="sr-only">{t('settingsUi.sources.filter')}</span>
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={t('settingsUi.sources.filter')} className="h-9 pl-8" />
              </label>
              <SegmentedControl
                aria-label={t('settingsUi.sources.filter')}
                value={tab}
                onValueChange={setTab}
                options={(['all', 'rss', 'x'] as const).map((value) => ({ value, label: t(`settingsUi.sources.tabs.${value}`) }))}
              />
            </div>

            {list.length === 0 && <p className="text-[13px] text-muted-foreground">{t('settingsUi.sources.empty')}</p>}
            {list.length > 0 && visible.length === 0 && <p className="text-[13px] text-muted-foreground">{t('settingsUi.sources.noMatch')}</p>}

            {visible.length > 0 && (
            <div data-testid="sources-scroll" className="max-h-[min(70vh,680px)] overflow-y-auto rounded-lg border border-border [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin]">
            <div className="sticky top-0 z-[1] hidden items-center gap-x-3 border-b border-border bg-card px-3 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase sm:flex">
              <SortHeader column="name" sort={sort} onSort={setSort} className="flex-1">{t('settingsUi.sources.columns.name')}</SortHeader>
              <span className="hidden w-44 md:block">{t('settingsUi.sources.columns.categories')}</span>
              <SortHeader column="weight" sort={sort} onSort={setSort} className="w-16">{t('settingsUi.sources.columns.weight')}</SortHeader>
              <SortHeader column="score" sort={sort} onSort={setSort} className="w-20 justify-end">{t('settingsUi.sources.columns.score')}</SortHeader>
              <SortHeader column="pace" sort={sort} onSort={setSort} className="w-20 justify-end">{t('settingsUi.sources.columns.pace')}</SortHeader>
              <SortHeader column="status" sort={sort} onSort={setSort} className="w-20">{t('settingsUi.sources.columns.status')}</SortHeader>
              <span aria-hidden="true" className="w-8" />
            </div>
            {groups.map((group) => {
              const inGroup = sortSources(visible.filter((source) => source.type === group), sort)
              if (inGroup.length === 0) return null
              return (
                <div key={group}>
                  <h3 className="border-b border-border bg-muted/40 px-3 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t(`settingsUi.sources.groups.${group}`)}</h3>
                  <ul className="border-b border-border last:border-b-0">
                    {inGroup.map((source) => (
                      <Fragment key={source.id}>
                        <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2.5 text-[13px] last:border-0 sm:flex-nowrap">
                          <Switch
                            checked={source.active}
                            aria-label={t('settingsUi.sources.toggle', { name: source.name })}
                            onCheckedChange={(checked) => patchSource(source.id, { active: checked })}
                          />
                          <SourceIcon name={source.name} />
                          <button
                            type="button"
                            aria-expanded={openId === source.id}
                            aria-label={t('settingsUi.sources.details', { name: source.name })}
                            onClick={() => setOpenId(openId === source.id ? null : source.id)}
                            className="min-w-0 flex-1 rounded text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                          >
                            <span className="flex items-center gap-2">
                              <span className="truncate font-medium">{source.name}</span>
                              {source.trialStartedAt && <TrialBadge startedAt={source.trialStartedAt} />}
                            </span>
                            <span className="block truncate font-mono text-[11px] text-muted-foreground">{source.url}</span>
                          </button>
                          <span className="hidden w-44 truncate text-muted-foreground md:block">
                            {source.stats.categories
                              .slice(0, 2)
                              .map((entry) => t(CATEGORY_LABEL[entry.category]))
                              .join(' · ')}
                          </span>
                          <span className="w-16 text-muted-foreground">{t(`settings.weight.${source.weight}`)}</span>
                          <SourceScore score={source.stats.averageScore} />
                          <SourcePace items={source.stats.itemsLast30Days} />
                          <span
                            className={cn(
                              'flex w-20 items-center gap-1.5 text-xs',
                              source.status === 'error' ? 'font-medium text-[#B91C1C] dark:text-red-400' : 'text-muted-foreground',
                            )}
                          >
                            <span aria-hidden="true" className={cn('size-[7px] rounded-full', STATUS_DOT[source.status])} />
                            {t(`settings.status.${source.status}`)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t('settingsUi.sources.deleteAria', { name: source.name })}
                            title={t('settingsUi.sources.delete')}
                            onClick={() => void confirmAndDelete(source)}
                            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </li>
                        {openId === source.id && (
                          <li>
                            <SourceDetail
                              source={source}
                              onClose={() => setOpenId(null)}
                              onChange={(patch) => patchSource(source.id, patch)}
                              onSync={async () => {
                                const report = await syncSourceNow({ data: { id: source.id } })
                                await refresh()
                                return t('settingsUi.sources.syncResult', { added: report.added, analyzed: report.analyzed })
                              }}
                              onDelete={() => void deleteOne(source)}
                            />
                          </li>
                        )}
                      </Fragment>
                    ))}
                  </ul>
                </div>
              )
            })}
            </div>
            )}
          </TabsPanel>
          <TabsPanel value="discover" keepMounted className="mt-5 outline-none">
            <SourceSuggestions onAdopted={() => void refresh()} onCountChange={setSuggestionCount} />
          </TabsPanel>
        </Tabs>
      </Section>

      <Section title={t('settingsUi.sources.xTitle')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('settingsUi.sources.xMode')}>
            {({ id }) => (
              <Select
                id={id}
                value={profile.x.mode}
                onChange={(mode) => void save({ x: { ...profile.x, mode } })}
                options={(['rsshub', 'api', 'none'] as const).map((value) => ({ value, label: t(`settingsUi.sources.xModes.${value}`) }))}
              />
            )}
          </Field>
          {profile.x.mode === 'rsshub' && (
            <Field label={t('settingsUi.sources.rsshubUrl')} hint={t('settingsUi.sources.rsshubHint')}>
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  defaultValue={profile.x.rsshubUrl ?? 'http://localhost:1200'}
                  onBlur={(event) => void save({ x: { ...profile.x, rsshubUrl: event.target.value.trim() } })}
                  className="h-9 font-mono text-xs"
                />
              )}
            </Field>
          )}
          {profile.x.mode === 'api' && <p className="text-[13px] text-muted-foreground">{t('settingsUi.sources.apiUnsupported')}</p>}
        </div>
        {profile.x.mode === 'rsshub' && <RsshubSetup />}
        {profile.x.mode === 'rsshub' && (
          <XHomeButton alreadyAdded={list.some((source) => source.url === X_HOME_URL)} onAdded={() => void refresh()} />
        )}
      </Section>
    </div>
  )
}

const TRIAL_DAYS = 14

function TrialBadge({ startedAt }: { startedAt: string }) {
  const { t } = useI18n()
  const daysLeft = Math.ceil(TRIAL_DAYS - (Date.now() - Date.parse(startedAt)) / (24 * 3600_000))
  return (
    <span className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-soft-foreground">
      {daysLeft > 0 ? t('discovery.trialBadge', { days: daysLeft }) : t('discovery.trialOver')}
    </span>
  )
}

const TAB_CLASS =
  'flex h-9 items-center gap-1.5 px-3 text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-selected:text-foreground'
