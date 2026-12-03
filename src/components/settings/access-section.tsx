import { startRegistration } from '@simplewebauthn/browser'
import { KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import { useI18n } from '@/i18n/i18n-provider'
import { finishPasskeyRegistration, signOut, startPasskeyRegistration } from '@/server/auth.functions'
import { Section } from './fields'

/** Hosted only: another passkey for a device outside the keychain, and signing out. */
export function AccessSection() {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)

  async function addPasskey() {
    setBusy(true)
    try {
      const start = await startPasskeyRegistration({ data: {} })
      if (!start.ok) throw new Error(start.error)
      const response = await startRegistration({ optionsJSON: JSON.parse(start.optionsJSON) })
      const done = await finishPasskeyRegistration({ data: { response } })
      if (!done.ok) throw new Error(done.error)
      toast.success(t('auth.passkeyAdded'))
    } catch (error) {
      console.error('Could not add the passkey', error)
      const name = error instanceof Error ? error.name : ''
      toast.error(name === 'NotAllowedError' || name === 'AbortError' ? t('auth.cancelled') : t('auth.failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={t('auth.accessTitle')} description={t('auth.accessIntro')}>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-10 px-3.5" disabled={busy} onClick={() => void addPasskey()}>
          <KeyRound aria-hidden="true" />
          {t('auth.addPasskey')}
        </Button>
        <Button
          variant="ghost"
          className="h-10 px-3.5"
          onClick={() => void signOut().then(() => window.location.assign('/login'))}
        >
          <LogOut aria-hidden="true" />
          {t('auth.signOut')}
        </Button>
      </div>
    </Section>
  )
}
