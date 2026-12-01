import { RefreshCw, Trash2, X as CloseIcon } from 'lucide-react'
import { useState } from 'react'

import { CATEGORY_LABEL } from '@/components/items/category'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CATEGORY_IDS } from '@/db/types'
import type { CategoryId, SourceWeight } from '@/db/types'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/i18n/i18n-provider'
import { shortDate } from '@/lib/format'
import type { SourceSummary } from '@/server/settings.server'
import { Field, parseKeywords, SwitchRow } from './fields'
import type { SourcePatch } from './sources-section'

export const FREQUENCIES = [15, 60, 360, 1440] as const

export function SourceDetail({
  source,
  onChange,
  onSync,
  onDelete,
  onClose,
}: {
  source: SourceSummary
  onChange: (patch: SourcePatch) => void
  onSync: () => Promise<string>
  onDelete: () => void
  onClose: () => void
}) {
  const { t, locale } = useI18n()
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const max = Math.max(1, ...source.stats.histogram)

  return (
    <div className="space-y-5 border-t border-border bg-surface px-4 py-5 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{source.name}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{source.url}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label={t('settingsUi.sources.close')} onClick={onClose}>
          <CloseIcon aria-hidden="true" />
        </Button>
      </div>

      {source.status === 'error' && source.lastError && (
        <div role="alert" className="rounded-lg border border-red-200 px-3 py-2 text-[13px] dark:border-red-900">
          <p className="font-medium text-[#B91C1C] dark:text-red-400">
            {t('settingsUi.sources.errorSince', { date: shortDate(source.lastError.since, locale) })}
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
            {source.lastError.code} · {source.lastError.message}
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-[13px] font-medium">{t('settings.aiCategories')}</p>
          {source.stats.categories.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('settingsUi.sources.noCategories')}</p>
          ) : (
            <ul className="space-y-1.5">
              {source.stats.categories.map(({ category, share }) => (
                <li key={category} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-2 text-xs">
                  <span className="truncate text-muted-foreground">{t(CATEGORY_LABEL[category])}</span>
                  <span className="h-1.5 rounded-full bg-border">
                    <span className="block h-full rounded-full bg-muted-foreground/60" style={{ width: `${share}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{share} %</span>
                </li>
              ))}
            </ul>
          )}
          <Field label={t('settings.forceCategory')} className="pt-2">
            {({ id }) => (
              <Select<CategoryId | ''>
                id={id}
                value={source.forcedCategory ?? ''}
                onChange={(value) => onChange({ forcedCategory: value === '' ? null : value })}
                options={[
                  { value: '', label: t('settingsUi.sources.forceNone') },
                  ...CATEGORY_IDS.map((category) => ({ value: category, label: t(CATEGORY_LABEL[category]) })),
                ]}
              />
            )}
          </Field>
        </div>

        <div className="space-y-2">
          <p className="text-[13px] font-medium">{t('settingsUi.sources.histogram')}</p>
          <div className="flex h-16 items-end gap-1" aria-hidden="true">
            {source.stats.histogram.map((count, index) => (
              <span key={index} className="flex-1 rounded-sm bg-muted-foreground/30" style={{ height: `${Math.max(4, (count / max) * 100)}%` }} />
            ))}
          </div>
          <p className="sr-only">{source.stats.histogram.join(', ')}</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('settingsUi.sources.frequency')}>
          {({ id }) => (
            <Select
              id={id}
              value={String(source.syncEveryMinutes)}
              onChange={(value) => onChange({ syncEveryMinutes: Number(value) })}
              options={FREQUENCIES.map((minutes) => ({ value: String(minutes), label: t(`settingsUi.sources.frequencies.${minutes}`) }))}
            />
          )}
        </Field>
        <Field label={t('settingsUi.sources.weightLabel')} hint={t('settingsUi.sources.weightHint')}>
          {({ id, describedBy }) => (
            <Select<SourceWeight>
              id={id}
              describedBy={describedBy}
              value={source.weight}
              onChange={(weight) => onChange({ weight })}
              options={(['reduce', 'normal', 'boost'] as const).map((weight) => ({ value: weight, label: t(`settings.weight.${weight}`) }))}
            />
          )}
        </Field>
        <Field label={t('settingsUi.sources.keepIf')} hint={t('settingsUi.sources.keywordsHint')}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              defaultValue={source.includeKeywords.join(', ')}
              onBlur={(event) => onChange({ includeKeywords: parseKeywords(event.target.value) })}
              className="h-9"
            />
          )}
        </Field>
        <Field label={t('settingsUi.sources.ignoreIf')} hint={t('settingsUi.sources.keywordsHint')}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              defaultValue={source.excludeKeywords.join(', ')}
              onBlur={(event) => onChange({ excludeKeywords: parseKeywords(event.target.value) })}
              className="h-9"
            />
          )}
        </Field>
      </div>

      <div className="max-w-md">
        {source.type === 'rss' && (
          <SwitchRow label={t('settingsUi.sources.fullText')} checked={source.fetchFullText} onCheckedChange={(fetchFullText) => onChange({ fetchFullText })} />
        )}
        <SwitchRow label={t('settingsUi.sources.alwaysBrief')} checked={source.alwaysInBrief} onCheckedChange={(alwaysInBrief) => onChange({ alwaysInBrief })} />
        {source.type === 'x' && (
          <SwitchRow
            label={t('settingsUi.sources.ignoreReposts')}
            checked={source.ignoreRepostsAndReplies}
            onCheckedChange={(ignoreRepostsAndReplies) => onChange({ ignoreRepostsAndReplies })}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true)
            setSyncMessage(await onSync())
            setSyncing(false)
          }}
        >
          <RefreshCw aria-hidden="true" className={syncing ? 'animate-spin' : undefined} />
          {t('settingsUi.sources.syncNow')}
        </Button>
        <Button
          variant="destructive"
          onClick={() => {
            if (window.confirm(t('settingsUi.sources.deleteConfirm', { name: source.name }))) onDelete()
          }}
        >
          <Trash2 aria-hidden="true" />
          {t('settingsUi.sources.delete')}
        </Button>
        {syncMessage && (
          <p role="status" className="text-xs text-muted-foreground">
            {syncMessage}
          </p>
        )}
      </div>
    </div>
  )
}
