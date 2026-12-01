import { Check, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { getTrialReviews, keepSource } from '@/server/discovery.functions'
import { removeSource } from '@/server/settings.functions'

type Review = Awaited<ReturnType<typeof getTrialReviews>>[number]

/** One card per source whose 2-week trial is over; it comes back until the user decides. */
export function TrialReviews({ onDecided }: { onDecided?: () => void }) {
  const { t } = useI18n()
  const [reviews, setReviews] = useState<Review[]>([])
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    getTrialReviews()
      .then(setReviews)
      .catch((error: unknown) => console.error('Could not load the trial reviews', error))
  }, [])

  async function decide(review: Review, keep: boolean) {
    setReviews((current) => current.filter((entry) => entry.id !== review.id))
    if (keep) await keepSource({ data: { id: review.id } })
    else await removeSource({ data: { id: review.id } })
    setDone(t(keep ? 'discovery.review.kept' : 'discovery.review.removed', { name: review.name }))
    onDecided?.()
  }

  if (reviews.length === 0) {
    return done ? (
      <p role="status" className="text-[13px] text-muted-foreground">
        {done}
      </p>
    ) : null
  }

  return (
    <div className="grid gap-2">
      {reviews.map((review) => (
        <section
          key={review.id}
          aria-label={t('discovery.review.title', { name: review.name })}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-border bg-brand-soft px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-soft-foreground">{t('discovery.review.title', { name: review.name })}</p>
            <p className="mt-0.5 text-[13px] text-foreground/80">
              {review.items === 0
                ? t('discovery.review.noItems')
                : t('discovery.review.stats', {
                    items: review.items,
                    score: review.averageScore ?? '—',
                    sessions: review.inSessions,
                    kept: review.kept,
                  })}{' '}
              {t('discovery.review.question')}
            </p>
          </div>
          <div className="flex gap-2">
            <Button className="h-9 px-3.5" onClick={() => decide(review, true)}>
              <Check aria-hidden="true" />
              {t('discovery.review.keep')}
            </Button>
            <Button variant="outline" className="h-9 px-3.5" onClick={() => decide(review, false)}>
              <Trash2 aria-hidden="true" />
              {t('discovery.review.remove')}
            </Button>
          </div>
        </section>
      ))}
    </div>
  )
}
