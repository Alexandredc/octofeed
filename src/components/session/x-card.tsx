import { Bookmark, Heart, MessageCircle, Repeat2, Share } from 'lucide-react'

import { ScoreBadge } from '@/components/items/score-badge'
import { SummaryNotice } from '@/components/items/summary-status'
import type { SummaryStatus } from '@/components/items/use-summarized-item'
import { useI18n } from '@/i18n/i18n-provider'
import { relativeTime } from '@/lib/format'
import type { ItemView } from '@/lib/item-view'
import { cn } from '@/lib/utils'

const AVATAR_COLORS = ['bg-[#1D4ED8]', 'bg-[#0E7490]', 'bg-[#047857]', 'bg-[#B45309]', 'bg-[#7C3AED]', 'bg-[#BE123C]']

function XAvatar({ handle, size }: { handle: string; size: 'lg' | 'md' }) {
  const color = AVATAR_COLORS[handle.length % AVATAR_COLORS.length]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white',
        color,
        size === 'lg' ? 'size-11 text-base' : 'size-9 text-sm',
      )}
    >
      {handle.replace(/^@/, '').charAt(0).toUpperCase()}
    </span>
  )
}

/** Placeholder for the official X logo (to take from the X brand kit). */
function XLogoSlot() {
  const { t } = useI18n()
  return (
    <span role="img" aria-label={t('sessionUi.xLogo')} className="inline-flex size-6 items-center justify-center rounded bg-[#0F1419] text-[11px] font-bold text-white">
      X
    </span>
  )
}

const ICONS = [MessageCircle, Repeat2, Heart, Bookmark, Share]

export function XCard({ item, now, summaryStatus = 'ready' }: { item: ItemView; now: Date; summaryStatus?: SummaryStatus }) {
  const { t, locale } = useI18n()
  const handle = item.author ?? item.sourceName
  const author = item.thread?.replies.find((reply) => reply.handle === handle && reply.role === 'author')
  const displayName = author?.displayName ?? handle.replace(/^@/, '')
  const post = item.thread?.post ?? item.tldr ?? item.title
  const replies = item.thread?.replies ?? []

  return (
    <article className="rounded-[20px] border border-[#EFF3F4] bg-white p-5 font-[system-ui,-apple-system,'Segoe_UI',sans-serif] text-[#0F1419] sm:p-7 dark:border-border dark:bg-card dark:text-foreground">
      <header className="flex items-start gap-3">
        <XAvatar handle={handle} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">{displayName}</p>
          <p className="truncate text-[15px] text-[#536471] dark:text-muted-foreground">
            {handle} · {t('sessionUi.readingTime', { n: item.readingMinutes })} ·{' '}
            <time dateTime={item.publishedAt}>{relativeTime(item.publishedAt, now, locale)}</time>
          </p>
        </div>
        <ScoreBadge score={item.score} breakdown={item.breakdown} />
        <XLogoSlot />
      </header>

      <p className="mt-4 text-[17px] leading-normal whitespace-pre-line">{post}</p>
      <SummaryNotice status={summaryStatus} className="mt-3" />

      <div aria-hidden="true" className="mt-4 flex max-w-md justify-between text-[#536471] dark:text-muted-foreground">
        {ICONS.map((Icon, index) => (
          <Icon key={index} className="size-[18px]" />
        ))}
      </div>

      {replies.length > 0 && (
        <ol className="mt-5 border-t border-[#EFF3F4] pt-4 dark:border-border">
          {replies.map((reply, index) => (
            <li key={`${reply.handle}-${index}`} className="relative flex gap-3 pb-4">
              {index < replies.length - 1 && (
                <span aria-hidden="true" className="absolute top-10 bottom-0 left-[17px] w-0.5 bg-[#CFD9DE] dark:bg-input" />
              )}
              <XAvatar handle={reply.handle} size="md" />
              <div className="min-w-0">
                <p className="text-[15px]">
                  <span className="font-bold">{reply.displayName}</span>{' '}
                  <span className="text-[#536471] dark:text-muted-foreground">{reply.handle}</span>
                </p>
                {reply.role === 'reply' && (
                  <p className="text-[13px] text-[#536471] dark:text-muted-foreground">
                    {t('session.replyingTo')} <span className="text-[#1D9BF0]">{handle}</span>
                  </p>
                )}
                <p className="mt-0.5 text-[15px] leading-normal">{reply.text}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {(item.thread?.conversationSummary || item.whyForYou) && (
        <div className="mt-2 rounded-xl border border-brand-border bg-brand-soft px-4 py-3 font-sans text-sm text-brand-soft-foreground">
          {item.thread?.conversationSummary && (
            <p>
              <span className="font-semibold">{t('sessionUi.conversation')} · </span>
              {item.thread.conversationSummary}
            </p>
          )}
          {item.whyForYou && (
            <p className={item.thread?.conversationSummary ? 'mt-2' : undefined}>
              <span className="font-semibold">{t('session.whyYou')} · </span>
              {item.whyForYou}
            </p>
          )}
        </div>
      )}
    </article>
  )
}
