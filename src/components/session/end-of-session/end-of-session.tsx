import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

import { CATEGORY_LABEL } from '@/components/items/category'
import { Button, buttonVariants } from '@/components/ui/button'
import type { CategoryId } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import type { ItemView } from '@/lib/item-view'
import { cn } from '@/lib/utils'
import { OrbitIllustration } from './orbit-illustration'
import type { OrbitTopic } from './orbit-illustration'

const CATEGORY_COLOR: Record<CategoryId, string> = {
  ia: 'var(--cat-ai)',
  cloud: 'var(--cat-cloud)',
  data: 'var(--cat-data)',
  secu: 'var(--cat-security)',
  tooling: 'var(--cat-tooling)',
  front: 'var(--cat-frontend)',
  orga: 'var(--cat-team)',
}

/** Categories of the items handled in the session, the most frequent first (all items when none was handled). */
export function sessionTopics(items: ItemView[]): CategoryId[] {
  const handled = items.filter((item) => item.action !== null)
  const counts = new Map<CategoryId, number>()
  for (const item of handled.length ? handled : items) {
    if (item.category) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([category]) => category)
}

export interface EndOfSessionProps {
  date: Date
  minutes: number
  items: ItemView[]
  /** Days in a row including today. */
  streakDays: number
  onReplay: () => void
  /** Extra action, such as rebuilding the session when items are waiting. */
  extra?: ReactNode
  /** Shown under the actions, such as the audio matinal. */
}

function Stat({ value, label, unit, accent }: { value: number; label: string; unit?: string; accent?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse items-center rounded-xl border border-border bg-card px-3 py-3.5 text-center sm:items-start sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:text-left">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className={cn('text-3xl leading-tight font-semibold tracking-[-0.03em] tabular-nums sm:text-4xl', accent && 'text-primary dark:text-brand-soft-foreground')}>
        {value}
        {unit && <span className="text-base font-medium text-muted-foreground sm:text-lg"> {unit}</span>}
      </dd>
    </div>
  )
}

/** Session finished: navy orbit panel on the left (above on tablets, left out on phones), the numbers on the right. */
export function EndOfSession({ date, minutes, items, streakDays, onReplay, extra }: EndOfSessionProps) {
  const { t, locale } = useI18n()
  const viewList = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    viewList.current?.focus({ preventScroll: true })
  }, [])

  const categories = sessionTopics(items)
  const topics: OrbitTopic[] = categories.map((category) => ({ label: t(CATEGORY_LABEL[category]), color: CATEGORY_COLOR[category] }))
  // Skipped items were not read: they count neither as seen nor in the reading time.
  const read = items.filter((item) => item.action !== null && item.action !== 'skipped')
  const seen = read.length
  const saved = items.filter((item) => item.action === 'saved').length
  const readingMinutes = read.reduce((sum, item) => sum + item.readingMinutes, 0)
  const dateLabel = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
  const subtitle =
    categories.length === 0
      ? t('sessionEnd.subtitleNone')
      : categories.length === 1
        ? t('sessionEnd.subtitleOne')
        : t('sessionEnd.subtitle', { count: categories.length })

  return (
    <main className="flex min-h-[calc(100dvh-var(--app-header-height,59px))] flex-col bg-background lg:flex-row">
      <div className="hidden shrink-0 items-center justify-center overflow-hidden bg-[#0B1F4D] sm:flex sm:h-[360px] lg:h-auto lg:w-1/2 lg:max-w-[720px]">
        <OrbitIllustration topics={topics} label={t('sessionEnd.illustration')} className="h-full w-full max-w-[720px]" />
      </div>

      <section className="of-fadeup flex flex-1 flex-col items-center justify-center gap-6 px-5 pt-8 pb-28 text-center sm:items-stretch sm:px-12 sm:pb-12 sm:text-left lg:px-14 xl:px-24">
        <p className="text-[13px] font-semibold tracking-[0.08em] text-primary uppercase dark:text-brand-soft-foreground">
          {t('sessionEnd.kicker', { date: dateLabel, minutes })}
        </p>

        <h1 className="text-4xl leading-[1.02] font-bold tracking-[-0.045em] sm:text-5xl xl:text-[52px]">
          {t('sessionEnd.titleLine1')}{' '}
          <br />
          {t('sessionEnd.titleLine2')}
        </h1>

        <p className="max-w-[460px] text-base leading-relaxed text-muted-foreground sm:text-lg">{subtitle}</p>

        <dl
          aria-label={t('sessionEnd.statsLabel')}
          className="grid w-full max-w-sm grid-cols-2 gap-2.5 sm:flex sm:max-w-none sm:flex-wrap sm:gap-8 sm:border-y sm:border-border sm:py-5"
        >
          <Stat value={seen} label={t('sessionEnd.itemsSeen')} />
          <Stat value={saved} label={t('sessionEnd.saved')} />
          <Stat value={readingMinutes} unit="min" label={t('sessionEnd.reading')} />
          <Stat value={streakDays} label={streakDays === 1 ? t('sessionEnd.streakOne') : t('sessionEnd.streak')} accent />
        </dl>

        <div className="flex w-full max-w-sm flex-col gap-2.5 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto">
          <Link ref={viewList} to="/list" className={cn(buttonVariants(), 'h-12 px-5 text-[15px] sm:h-11 sm:text-sm')}>
            {t('sessionEnd.viewList')}
          </Link>
          <Button variant="outline" className="h-12 px-5 text-[15px] sm:h-11 sm:text-sm" onClick={onReplay}>
            {t('sessionEnd.replay')}
          </Button>
          {extra}
        </div>
      </section>
    </main>
  )
}
