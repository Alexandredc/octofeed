import { Loader2 } from 'lucide-react'

import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import type { SummaryStatus } from './use-summarized-item'

/** Shown in place of the summary while it is written, or when it could not be. */
export function SummaryNotice({ status, className }: { status: SummaryStatus; className?: string }) {
  const { t } = useI18n()
  if (status === 'ready') return null
  return (
    <p role="status" className={cn('flex items-center gap-2 text-sm text-muted-foreground', className)}>
      {status === 'loading' && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
      {status === 'loading' ? t('sessionUi.summaryLoading') : t('sessionUi.summaryFailed')}
    </p>
  )
}
