import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n/i18n-provider'
import type { ScoreBreakdown } from '@/lib/item-view'
import { scoreTier } from '@/lib/score'
import { cn } from '@/lib/utils'

const PILL = {
  high: 'bg-score-high-bg text-score-high-fg',
  mid: 'bg-score-mid-bg text-score-mid-fg',
  low: 'bg-score-low-bg text-score-low-fg',
}

const OUTLINE = {
  high: 'border-score-chip-high/55 font-semibold text-score-chip-high',
  mid: 'border-score-chip-mid/40 text-score-chip-mid',
  low: 'border-score-chip-low/30 text-score-chip-low',
}

const DIGIT = {
  high: 'text-[#15803D] dark:text-score-high-fg',
  mid: 'text-foreground',
  low: 'text-[#A1A1AA]',
}

/** Score /100 with its breakdown in a tooltip. `variant="chip"` is the small outlined badge of the list. */
export function ScoreBadge({
  score,
  breakdown,
  variant = 'pill',
}: {
  score: number | null
  breakdown: ScoreBreakdown | null
  variant?: 'pill' | 'chip' | 'digit'
}) {
  const { t } = useI18n()
  if (score === null) {
    if (variant === 'chip') {
      return (
        <span
          role="img"
          aria-label={t('sessionUi.noScore')}
          title={t('sessionUi.noScore')}
          className="inline-flex h-[22px] min-w-8 items-center justify-center rounded-md border border-dashed border-score-chip-low/30 px-1.5 text-xs text-score-chip-low"
        >
          –
        </span>
      )
    }
    return <span className="text-xs whitespace-nowrap text-muted-foreground">{t('sessionUi.noScore')}</span>
  }
  const tier = scoreTier(score)
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={t('sessionUi.scoreLabel', { score })}
        className={cn(
          'font-semibold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          variant === 'pill' && cn('inline-flex h-7 items-center rounded-full px-2.5 text-sm', PILL[tier]),
          variant === 'chip' && cn('inline-flex h-[22px] min-w-8 items-center justify-center gap-0.5 rounded-md border px-1.5 text-xs', OUTLINE[tier]),
          variant === 'digit' && cn('text-[13px]', DIGIT[tier]),
        )}
      >
        {variant === 'chip' && tier === 'high' && (
          <span aria-hidden="true" className="-ml-0.5 text-[10px] leading-none">
            🔥
          </span>
        )}
        {score}
      </TooltipTrigger>
      {breakdown && <TooltipContent>{t('sessionUi.breakdown', { ...breakdown })}</TooltipContent>}
    </Tooltip>
  )
}
