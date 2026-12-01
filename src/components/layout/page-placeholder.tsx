import { useI18n } from '@/i18n/i18n-provider'
import type { TranslationKey } from '@/i18n/messages'

/** Temporary body for screens that are not built yet. */
export function PagePlaceholder({ title }: { title: TranslationKey }) {
  const { t } = useI18n()
  return (
    <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8">
      <h1 className="text-2xl font-semibold tracking-[-0.025em]">{t(title)}</h1>
      <p className="mt-2 text-muted-foreground">{t('app.comingSoon')}</p>
    </main>
  )
}
