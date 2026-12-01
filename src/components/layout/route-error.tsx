import { useRouter } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'

/** Error body for a route whose data could not load. */
export function RouteError({ error }: { error: unknown }) {
  const { t } = useI18n()
  const router = useRouter()
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-xl font-semibold">{t('sessionUi.loadError')}</h1>
      <p className="mt-2 font-mono text-xs break-words text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      <Button className="mt-6" onClick={() => void router.invalidate()}>
        {t('sessionUi.retry')}
      </Button>
    </main>
  )
}
