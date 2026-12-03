import { ArrowUpRight } from 'lucide-react'

import { CATEGORY_LABEL, CATEGORY_TEXT } from '@/components/items/category'
import { ScoreBadge } from '@/components/items/score-badge'
import { SummaryNotice } from '@/components/items/summary-status'
import type { SummaryStatus } from '@/components/items/use-summarized-item'
import { useI18n } from '@/i18n/i18n-provider'
import { domainOf, relativeTime } from '@/lib/format'
import type { ItemView } from '@/lib/item-view'
import { cn } from '@/lib/utils'

export function SourceIcon({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-[22px] shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold text-muted-foreground',
        className,
      )}
    >
      {name.replace(/^@/, '').charAt(0).toUpperCase()}
    </span>
  )
}

export function ArticleCard({ item, now, summaryStatus = 'ready' }: { item: ItemView; now: Date; summaryStatus?: SummaryStatus }) {
  const { t, locale } = useI18n()
  const domain = domainOf(item.url)

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="px-5 pt-6 pb-7 sm:px-11 sm:pt-9">
        <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
          <SourceIcon name={item.sourceName} />
          <span className="truncate">
            <span className="font-medium text-foreground">{item.sourceName}</span>
            {' · '}
            {t('sessionUi.readingTime', { n: item.readingMinutes })}
            {' · '}
            <time dateTime={item.publishedAt}>{relativeTime(item.publishedAt, now, locale)}</time>
          </span>
          <span className="ml-auto">
            <ScoreBadge score={item.score} breakdown={item.breakdown} />
          </span>
        </div>

        {item.category && (
          <p className={cn('mt-6 text-xs font-bold tracking-wide uppercase', CATEGORY_TEXT[item.category])}>
            {t(CATEGORY_LABEL[item.category])}
          </p>
        )}
        <h2 className="mt-2 text-[26px] leading-tight font-bold tracking-[-0.035em] sm:text-4xl">{item.title}</h2>
        {item.tldr && <p className="mt-4 text-[17px] leading-relaxed text-[#3F3F46] sm:text-[19px] dark:text-foreground/85">{item.tldr}</p>}
        <SummaryNotice status={summaryStatus} className="mt-4" />
      </div>

      <div className="border-t border-border bg-surface px-5 py-6 sm:px-11 sm:py-8">
        {item.keyPoints.length > 0 && (
          <>
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t('session.keyPoints')}</h3>
            <ol className="mt-4 space-y-3">
              {item.keyPoints.map((point, index) => (
                <li key={point} className="flex gap-4 text-[15px] leading-relaxed">
                  <span className="font-mono text-sm font-semibold text-primary tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ol>
          </>
        )}
        {item.whyForYou && (
          <div className="mt-6 rounded-xl border border-brand-border bg-brand-soft px-4 py-3 text-sm text-brand-soft-foreground">
            <span className="font-semibold">{t('session.whyYou')} · </span>
            {item.whyForYou}
          </div>
        )}
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          {t('session.readFull')} {domain ?? t('session.site')}
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    </article>
  )
}
