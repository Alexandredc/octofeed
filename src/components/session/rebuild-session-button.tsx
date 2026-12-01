import { useRouter } from '@tanstack/react-router'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { ComponentProps } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import { rebuildSession } from '@/server/session.functions'

/** Ranks today's session again with the items analysed since it was built. */
export function RebuildSessionButton({
  minutes,
  variant = 'outline',
  className,
}: {
  minutes: 15 | 30 | 60
  variant?: ComponentProps<typeof Button>['variant']
  className?: string
}) {
  const { t } = useI18n()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function rebuild() {
    setBusy(true)
    setFailed(false)
    try {
      await rebuildSession({ data: { minutes } })
      await router.invalidate()
    } catch (error) {
      console.error('Could not rebuild the session', error)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-col items-center gap-1">
      <Button variant={variant} disabled={busy} onClick={() => void rebuild()} className={cn('h-10 px-4', className)}>
        <RefreshCw aria-hidden="true" className={cn(busy && 'animate-spin')} />
        {busy ? t('sessionUi.rebuilding') : t('sessionUi.rebuild')}
      </Button>
      {failed && (
        <span role="alert" className="text-xs text-destructive">
          {t('sessionUi.rebuildError')}
        </span>
      )}
    </span>
  )
}
