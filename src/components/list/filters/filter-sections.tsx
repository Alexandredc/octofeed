import { Check } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { CATEGORY_DOT } from '@/components/items/category'
import { Checkbox } from '@/components/ui/checkbox'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Toggle } from '@/components/ui/toggle'
import type { CategoryId } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import type { TranslationKey } from '@/i18n/messages'
import { cn } from '@/lib/utils'
import { DEFAULT_LIST_FILTERS, LENGTH_STEPS, PERIOD_STEPS, SCORE_STEPS } from './list-filters'
import type { KindFilter, ListFilters, SortKey } from './list-filters'

export interface SourceOption {
  id: string
  label: string
  kind: 'article' | 'x'
  count: number
}

export interface CategoryOption {
  id: CategoryId
  label: string
  count: number
}

type Change = (next: ListFilters) => void
type Translate = ReturnType<typeof useI18n>['t']

/** Past this many sources, the Source menu gets a search field. */
const SOURCE_SEARCH_FROM = 8
const ANY = 'any'

export const periodKey = (hours: number) => `listUi.toolbar.periodBadge.${hours}` as TranslationKey

/** What each column's badge says while its filter is set. */
export function columnBadges(filters: ListFilters, t: Translate) {
  const sources = [filters.kind !== 'all' ? t(`listUi.toolbar.kinds.${filters.kind}`) : '', filters.sourceIds.length ? String(filters.sourceIds.length) : '']
  return {
    score: filters.minScore !== null ? `≥ ${filters.minScore}` : null,
    source: sources.filter(Boolean).join(' · ') || null,
    category: filters.categoryIds.length ? String(filters.categoryIds.length) : null,
    length: filters.maxMinutes !== null ? `≤ ${filters.maxMinutes}` : null,
    received: filters.receivedWithinHours !== null ? t(periodKey(filters.receivedWithinHours)) : null,
  }
}

export function SectionTitle({ children, divider = false }: { children: ReactNode; divider?: boolean }) {
  return (
    <p className={cn('px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase', divider && 'mt-1.5 border-t border-border pt-2.5')}>
      {children}
    </p>
  )
}

function SortToggle({ sortKey, label, filters, onChange }: { sortKey: SortKey; label: string; filters: ListFilters; onChange: Change }) {
  return (
    <Toggle
      pressed={filters.sort === sortKey}
      onPressedChange={(pressed) => onChange({ ...filters, sort: pressed ? sortKey : DEFAULT_LIST_FILTERS.sort })}
      className="group h-[34px] w-full justify-start border-transparent px-2.5 text-[13px] text-foreground data-pressed:border-transparent"
    >
      <span className="flex-1 text-left">{label}</span>
      <Check aria-hidden="true" className="hidden text-primary group-data-pressed:block" />
    </Toggle>
  )
}

function Steps({
  label,
  anyLabel,
  steps,
  value,
  format,
  onValueChange,
}: {
  label: string
  anyLabel: string
  steps: readonly number[]
  value: number | null
  format: (step: number) => string
  onValueChange: (value: number | null) => void
}) {
  return (
    <div className="px-1 pt-1 pb-1.5">
      <SegmentedControl<string>
        aria-label={label}
        value={value === null ? ANY : String(value)}
        onValueChange={(next) => onValueChange(next === ANY ? null : Number(next))}
        options={[{ value: ANY, label: anyLabel }, ...steps.map((step) => ({ value: String(step), label: format(step) }))]}
        className="w-full"
        itemClassName="flex-1 px-1.5 whitespace-nowrap"
      />
    </div>
  )
}

function CheckRow({ checked, onToggle, count, children }: { checked: boolean; onToggle: () => void; count: number; children: ReactNode }) {
  return (
    <label className="flex min-h-[34px] cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] hover:bg-muted">
      <Checkbox checked={checked} onCheckedChange={onToggle} />
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
    </label>
  )
}

const toggled = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value])

export function ScoreFilter({ filters, onChange }: { filters: ListFilters; onChange: Change }) {
  const { t } = useI18n()
  return (
    <>
      <SectionTitle>{t('listUi.toolbar.sort')}</SectionTitle>
      <SortToggle sortKey="score" label={t('listUi.toolbar.sortScore')} filters={filters} onChange={onChange} />
      <SectionTitle divider>{t('listUi.toolbar.minScore')}</SectionTitle>
      <Steps
        label={t('listUi.toolbar.minScore')}
        anyLabel={t('listUi.toolbar.anyScore')}
        steps={SCORE_STEPS}
        value={filters.minScore}
        format={(step) => `≥ ${step}`}
        onValueChange={(minScore) => onChange({ ...filters, minScore })}
      />
    </>
  )
}

export function LengthFilter({ filters, onChange }: { filters: ListFilters; onChange: Change }) {
  const { t } = useI18n()
  return (
    <>
      <SectionTitle>{t('listUi.toolbar.sort')}</SectionTitle>
      <SortToggle sortKey="length" label={t('listUi.toolbar.sortLength')} filters={filters} onChange={onChange} />
      <SectionTitle divider>{t('listUi.toolbar.maxLength')}</SectionTitle>
      <Steps
        label={t('listUi.toolbar.maxLength')}
        anyLabel={t('listUi.toolbar.anyLength')}
        steps={LENGTH_STEPS}
        value={filters.maxMinutes}
        format={(step) => t('listUi.toolbar.lengthStep', { n: step })}
        onValueChange={(maxMinutes) => onChange({ ...filters, maxMinutes })}
      />
    </>
  )
}

export function ReceivedFilter({ filters, onChange }: { filters: ListFilters; onChange: Change }) {
  const { t } = useI18n()
  return (
    <>
      <SectionTitle>{t('listUi.toolbar.sort')}</SectionTitle>
      <SortToggle sortKey="recent" label={t('listUi.toolbar.sortRecent')} filters={filters} onChange={onChange} />
      <SectionTitle divider>{t('listUi.toolbar.period')}</SectionTitle>
      <Steps
        label={t('listUi.toolbar.period')}
        anyLabel={t('listUi.toolbar.anyPeriod')}
        steps={PERIOD_STEPS}
        value={filters.receivedWithinHours}
        format={(step) => t(periodKey(step))}
        onValueChange={(receivedWithinHours) => onChange({ ...filters, receivedWithinHours })}
      />
    </>
  )
}

function SourceIcon({ source }: { source: SourceOption }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-5 shrink-0 items-center justify-center text-[10px] font-bold text-white',
        source.kind === 'x' ? 'rounded-full bg-zinc-950 dark:bg-zinc-700' : 'rounded-[5px] bg-zinc-400 dark:bg-zinc-600',
      )}
    >
      {source.kind === 'x' ? '𝕏' : source.label.charAt(0).toUpperCase()}
    </span>
  )
}

export function SourceFilter({ filters, onChange, sources }: { filters: ListFilters; onChange: Change; sources: SourceOption[] }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const ofKind = sources.filter((source) => filters.kind === 'all' || source.kind === filters.kind)
  const needle = query.trim().toLocaleLowerCase()
  const shown = needle ? ofKind.filter((source) => source.label.toLocaleLowerCase().includes(needle)) : ofKind

  return (
    <>
      <div className="px-1 pt-1 pb-1.5">
        <SegmentedControl<KindFilter>
          aria-label={t('listUi.toolbar.kind')}
          value={filters.kind}
          onValueChange={(kind) => onChange({ ...filters, kind })}
          options={(['all', 'article', 'x'] as const).map((kind) => ({ value: kind, label: t(`listUi.toolbar.kinds.${kind}`) }))}
          className="w-full"
          itemClassName="flex-1"
        />
      </div>
      {sources.length > SOURCE_SEARCH_FROM && (
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('listUi.toolbar.filterSources')}
          aria-label={t('listUi.toolbar.filterSourcesLabel')}
          className="mx-1 mb-1 h-8 w-[calc(100%-8px)] rounded-lg border border-input bg-background px-2.5 text-[13px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      )}
      <div role="group" aria-label={t('listUi.toolbar.sourceList')} className="scroll-thin max-h-72 overflow-y-auto">
        {shown.map((source) => (
          <CheckRow
            key={source.id}
            checked={filters.sourceIds.includes(source.id)}
            onToggle={() => onChange({ ...filters, sourceIds: toggled(filters.sourceIds, source.id) })}
            count={source.count}
          >
            <SourceIcon source={source} />
            <span className="truncate">{source.label}</span>
          </CheckRow>
        ))}
        {shown.length === 0 && <p className="px-2.5 py-3 text-center text-[13px] text-muted-foreground">{t('listUi.toolbar.noResult')}</p>}
      </div>
    </>
  )
}

export function CategoryFilter({ filters, onChange, categories }: { filters: ListFilters; onChange: Change; categories: CategoryOption[] }) {
  const { t } = useI18n()
  return (
    <div role="group" aria-label={t('listUi.toolbar.categoryList')}>
      {categories.map((category) => (
        <CheckRow
          key={category.id}
          checked={filters.categoryIds.includes(category.id)}
          onToggle={() => onChange({ ...filters, categoryIds: toggled(filters.categoryIds, category.id) })}
          count={category.count}
        >
          <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', CATEGORY_DOT[category.id])} />
          <span className="truncate">{category.label}</span>
        </CheckRow>
      ))}
    </div>
  )
}
