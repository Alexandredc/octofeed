import { Star, X as RemoveIcon } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { ProfileRow } from '@/db/schema'
import type { ScoreWeights, Topic } from '@/db/types'
import { Toggle } from '@ui-sdk/react/toggle'

import { useI18n } from '@/i18n/i18n-provider'
import { CRITERIA } from '@/lib/score'
import { cn } from '@/lib/utils'
import { Field, Section } from './fields'
import type { ProfileUpdate } from './use-profile'

const FILTERED_EXPIRY = [1, 2, 3, 7, 14, 0] as const

export function TopicsEditor({ topics, onChange }: { topics: Topic[]; onChange: (topics: Topic[]) => void }) {
  const { t } = useI18n()
  const [draft, setDraft] = useState('')

  function add() {
    const label = draft.trim()
    if (!label || topics.some((topic) => topic.label.toLowerCase() === label.toLowerCase())) return
    onChange([...topics, { label, level: 'followed' }])
    setDraft('')
  }

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-2">
        {topics.map((topic) => (
          <li key={topic.label} className="flex items-center rounded-full border border-border bg-background text-[13px]">
            <Toggle
              pressed={topic.level === 'priority'}
              onPressedChange={() =>
                onChange(
                  topics.map((entry) =>
                    entry.label === topic.label ? { ...entry, level: entry.level === 'priority' ? 'followed' : 'priority' } : entry,
                  ),
                )
              }
              className="flex h-8 items-center gap-1.5 rounded-l-full pr-1 pl-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-pressed:font-semibold data-pressed:text-brand-soft-foreground"
              title={topic.level === 'priority' ? t('settingsUi.score.priority') : t('settingsUi.score.followed')}
            >
              <Star className={cn('size-3.5', topic.level === 'priority' ? 'fill-current' : 'opacity-40')} aria-hidden="true" />
              {topic.label}
              <span className="sr-only">
                {' '}
                ({topic.level === 'priority' ? t('settingsUi.score.priority') : t('settingsUi.score.followed')})
              </span>
            </Toggle>
            <button
              type="button"
              aria-label={t('settingsUi.score.remove', { label: topic.label })}
              onClick={() => onChange(topics.filter((entry) => entry.label !== topic.label))}
              className="flex size-8 items-center justify-center rounded-r-full text-muted-foreground hover:text-foreground"
            >
              <RemoveIcon className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex max-w-sm gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <Input
          aria-label={t('settingsUi.score.topicAdd')}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('settingsUi.score.topicPh')}
          className="h-9"
        />
        <Button type="submit" variant="outline" className="h-9">
          {t('settingsUi.score.topicAdd')}
        </Button>
      </form>
    </div>
  )
}

export function ScoreSection({ profile, save }: { profile: ProfileRow; save: (patch: ProfileUpdate) => Promise<void> }) {
  const { t } = useI18n()
  const [weights, setWeights] = useState<ScoreWeights>(profile.scoreWeights)

  return (
    <div className="space-y-5">
      <Section title={t('settingsUi.score.weights')} description={t('settingsUi.score.weightsHint')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {CRITERIA.map((criterion) => (
            <Field key={criterion} label={`${t(`settingsUi.score.criteria.${criterion}`)} · ${weights[criterion]}`}>
              {({ id }) => (
                <input
                  id={id}
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={weights[criterion]}
                  onChange={(event) => setWeights({ ...weights, [criterion]: Number(event.target.value) })}
                  onPointerUp={() => void save({ scoreWeights: weights })}
                  onKeyUp={() => void save({ scoreWeights: weights })}
                  className="w-full accent-[var(--primary)]"
                />
              )}
            </Field>
          ))}
        </div>
      </Section>
      <Section title={t('settingsUi.score.topics')}>
        <TopicsEditor topics={profile.topics} onChange={(topics) => void save({ topics })} />
        <Field label={t('settingsUi.score.filteredExpiry')} hint={t('settingsUi.score.filteredExpiryHint')}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              describedBy={describedBy}
              value={String(profile.filteredExpiryDays)}
              onChange={(value) => void save({ filteredExpiryDays: Number(value) })}
              options={FILTERED_EXPIRY.map((days) => ({
                value: String(days),
                label: days === 0 ? t('settingsUi.score.filteredKeep') : days === 1 ? t('settingsUi.score.filteredOneDay') : t('settingsUi.score.filteredDays', { n: days }),
              }))}
              className="max-w-56"
            />
          )}
        </Field>
        <Field label={t('settingsUi.score.context')} hint={t('settingsUi.score.contextHint')}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              defaultValue={profile.context}
              rows={4}
              maxLength={4000}
              onBlur={(event) => event.target.value !== profile.context && void save({ context: event.target.value })}
            />
          )}
        </Field>
      </Section>
    </div>
  )
}
