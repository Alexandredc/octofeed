import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from '@ui-sdk/react/drawer'
import { ListFilter, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { CategoryFilter, LengthFilter, ReceivedFilter, ScoreFilter, SectionTitle, SourceFilter } from './filter-sections'
import type { CategoryOption, SourceOption } from './filter-sections'
import { clearFilters, countActiveFilters } from './list-filters'
import type { ListFilters } from './list-filters'

/** On a phone, the column menus become the sections of one sheet. */
export function MobileFilters({
  filters,
  onChange,
  sources,
  categories,
  shown,
}: {
  filters: ListFilters
  onChange: (next: ListFilters) => void
  sources: SourceOption[]
  categories: CategoryOption[]
  shown: number
}) {
  const { t } = useI18n()
  const active = countActiveFilters(filters)
  const sections = [
    { key: 'score', title: t('listUi.toolbar.cols.score'), body: <ScoreFilter filters={filters} onChange={onChange} /> },
    { key: 'source', title: t('listUi.toolbar.cols.source'), body: <SourceFilter filters={filters} onChange={onChange} sources={sources} /> },
    { key: 'category', title: t('listUi.toolbar.cols.category'), body: <CategoryFilter filters={filters} onChange={onChange} categories={categories} /> },
    { key: 'length', title: t('listUi.toolbar.cols.length'), body: <LengthFilter filters={filters} onChange={onChange} /> },
    { key: 'received', title: t('listUi.toolbar.cols.received'), body: <ReceivedFilter filters={filters} onChange={onChange} /> },
  ]

  return (
    <Drawer side="bottom">
      <DrawerTrigger render={<Button variant="outline" className="h-11 shrink-0 gap-2 px-3.5" />}>
        <ListFilter aria-hidden="true" className="size-4" />
        {t('listUi.toolbar.filter')}
        {active > 0 && (
          <span className="inline-flex h-5 items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">{active}</span>
        )}
      </DrawerTrigger>
      <DrawerBackdrop className="fixed inset-0 z-40 bg-black/30" />
      <DrawerContent className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border-t border-border bg-background">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <DrawerTitle className="text-base font-semibold">{t('listUi.toolbar.filtersTitle')}</DrawerTitle>
          {active > 0 && (
            <button type="button" onClick={() => onChange(clearFilters(filters))} className="ml-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
              {t('listUi.toolbar.clearAll')}
            </button>
          )}
          <span className="flex-1" />
          <DrawerClose render={<Button variant="ghost" size="icon" aria-label={t('listUi.close')} />}>
            <X aria-hidden="true" />
          </DrawerClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {sections.map((section) => (
            <section key={section.key} aria-label={section.title} className="border-b border-border py-2 last:border-0">
              <SectionTitle>{section.title}</SectionTitle>
              {section.body}
            </section>
          ))}
        </div>
        <div className="border-t border-border p-3">
          <DrawerClose render={<Button className="h-11 w-full" />}>{t('listUi.toolbar.showResults', { n: shown })}</DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
