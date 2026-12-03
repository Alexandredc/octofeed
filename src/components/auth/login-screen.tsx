import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { KeyRound } from 'lucide-react'
import { useId, useState } from 'react'

import { LogoMark } from '@/components/brand/logo-mark'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n/i18n-provider'
import { finishPasskeyLogin, finishPasskeyRegistration, startPasskeyLogin, startPasskeyRegistration } from '@/server/auth.functions'
import type { AuthErrorCode } from '@/server/auth/passkeys.server'

/** Only somewhere that the browser treats as safe: a site path, never another origin. */
export function safeNext(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && next !== '/login' ? next : '/session'
}

/** Sign-in once hosted: the owner's passkey, or, on the first visit, creating it with the setup code. */
export function LoginScreen({ hasPasskey, next, onSignedIn }: { hasPasskey: boolean; next?: string; onSignedIn?: (target: string) => void }) {
  const { t } = useI18n()
  const [setupCode, setSetupCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const codeId = useId()

  const messages: Record<AuthErrorCode, string> = {
    'setup-code': t('auth.wrongCode'),
    'unknown-passkey': t('auth.unknownPasskey'),
    'not-allowed': t('auth.failed'),
    failed: t('auth.failed'),
  }

  type Failure = { error: AuthErrorCode; detail?: string } | null

  async function run(action: () => Promise<Failure>) {
    setBusy(true)
    setError(null)
    setDetail(null)
    try {
      const failure = await action()
      if (failure) {
        setError(messages[failure.error])
        setDetail(failure.detail ?? null)
        return
      }
      const target = safeNext(next)
      if (onSignedIn) onSignedIn(target)
      else window.location.assign(target)
    } catch (failure) {
      // The browser's own refusals: the visitor closed the prompt, or it timed out.
      console.error('Passkey sign-in failed', failure)
      const name = failure instanceof Error ? failure.name : ''
      setError(name === 'NotAllowedError' || name === 'AbortError' ? t('auth.cancelled') : t('auth.failed'))
      setDetail(failure instanceof Error ? `${failure.name}: ${failure.message}`.slice(0, 300) : null)
    } finally {
      setBusy(false)
    }
  }

  const signIn = () =>
    run(async () => {
      const start = await startPasskeyLogin()
      if (!start.ok) return start
      const response = await startAuthentication({ optionsJSON: JSON.parse(start.optionsJSON) })
      const done = await finishPasskeyLogin({ data: { response } })
      return done.ok ? null : done
    })

  const create = () =>
    run(async () => {
      const start = await startPasskeyRegistration({ data: { setupCode } })
      if (!start.ok) return start
      const response = await startRegistration({ optionsJSON: JSON.parse(start.optionsJSON) })
      const done = await finishPasskeyRegistration({ data: { response, setupCode } })
      return done.ok ? null : done
    })

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <LogoMark size={28} />
          <span className="text-lg font-semibold tracking-[-0.02em]">Octofeed</span>
        </div>
        <h1 className="mt-6 text-xl font-semibold tracking-[-0.02em]">{hasPasskey ? t('auth.title') : t('auth.setupTitle')}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{hasPasskey ? t('auth.intro') : t('auth.setupIntro')}</p>

        {hasPasskey ? (
          <Button className="mt-6 h-11 w-full text-[15px]" disabled={busy} onClick={() => void signIn()}>
            <KeyRound aria-hidden="true" />
            {busy ? t('auth.waiting') : t('auth.signIn')}
          </Button>
        ) : (
          <form
            className="mt-6 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              void create()
            }}
          >
            <div className="grid gap-1.5">
              <label htmlFor={codeId} className="text-[13px] font-medium">
                {t('auth.setupCode')}
              </label>
              <Input
                id={codeId}
                type="password"
                autoComplete="off"
                value={setupCode}
                onChange={(event) => setSetupCode(event.target.value)}
                className="h-11"
              />
              <p className="text-xs text-muted-foreground">{t('auth.setupCodeHint')}</p>
            </div>
            <Button type="submit" className="h-11 text-[15px]" disabled={busy || setupCode.trim().length === 0}>
              <KeyRound aria-hidden="true" />
              {busy ? t('auth.waiting') : t('auth.create')}
            </Button>
          </form>
        )}

        {error && (
          <div role="alert" className="mt-4 grid gap-1">
            <p className="text-[13px] font-medium text-[#B91C1C] dark:text-red-400">{error}</p>
            {detail && <p className="font-mono text-[11px] break-words text-muted-foreground">{detail}</p>}
          </div>
        )}
      </div>
    </main>
  )
}
