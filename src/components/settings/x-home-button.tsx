import { Check, Plus } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { X_HOME_URL } from '@/server/ingest/x-source'
import { createSource } from '@/server/settings.functions'

/** Adds the X "Following" timeline (all followed accounts) as one source. */
export function XHomeButton({ alreadyAdded, onAdded }: { alreadyAdded: boolean; onAdded?: () => void }) {
  const { t } = useI18n()
  const [added, setAdded] = useState(alreadyAdded)
  const [busy, setBusy] = useState(false)

  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-[13px] font-semibold">{t('settingsUi.sources.homeTitle')}</p>
      <p className="mt-1 text-[13px] text-muted-foreground">{t('settingsUi.sources.homeText')}</p>
      {added ? (
        <p role="status" className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-status-ok">
          <Check className="size-4" aria-hidden="true" />
          {t('settingsUi.sources.homeAdded')}
        </p>
      ) : (
        <Button
          className="mt-3"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await createSource({
                data: { type: 'x', name: t('settingsUi.sources.homeName'), url: X_HOME_URL, syncEveryMinutes: 15 },
              })
              setAdded(true)
              onAdded?.()
            } finally {
              setBusy(false)
            }
          }}
        >
          <Plus aria-hidden="true" />
          {t('settingsUi.sources.homeAdd')}
        </Button>
      )}
    </div>
  )
}
