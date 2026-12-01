import { useRouter } from '@tanstack/react-router'
import { KeyRound, Play, RefreshCw, Square } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n/i18n-provider'
import { translateList } from '@/i18n/messages'
import { cn } from '@/lib/utils'
import { getRsshubStatus, removeRsshub, setupRsshub } from '@/server/rsshub.functions'

type Status = Awaited<ReturnType<typeof getRsshubStatus>>
type Result = Awaited<ReturnType<typeof setupRsshub>>

/** Starts RSSHub in Docker from the X session token the user pastes, with how to find it. */
export function RsshubSetup() {
  const { t, locale } = useI18n()
  const router = useRouter()
  const [status, setStatus] = useState<Status | null>(null)
  const [token, setToken] = useState('')
  const [replaceOther, setReplaceOther] = useState(false)
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)

  async function check() {
    setStatus(null)
    try {
      setStatus(await getRsshubStatus())
    } catch (error) {
      console.error('Could not check RSSHub', error)
      setMessage({ text: t('settingsUi.rsshub.result.network'), tone: 'error' })
    }
  }

  useEffect(() => {
    void check()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on mount
  }, [])

  // Set up already, by Octofeed or by hand: only the status, the form opens on demand.
  const configured = status?.docker === 'ok' && status.reachable
  const compact = configured && !expanded
  const otherRsshub = status?.docker === 'ok' && status.portTakenBy && /rsshub/i.test(status.portTakenBy.image) ? status.portTakenBy : null
  const blocked = status?.docker === 'ok' && status.portTakenBy !== null && !otherRsshub
  const canLaunch = status?.docker === 'ok' && !blocked && (!otherRsshub || replaceOther) && token.trim().length > 0 && !busy

  async function launch() {
    setBusy(true)
    setMessage(null)
    let result: Result
    try {
      result = await setupRsshub({ data: { token: token.trim(), replaceOther } })
    } catch (error) {
      console.error('Could not start RSSHub', error)
      setMessage({ text: t('settingsUi.rsshub.result.network'), tone: 'error' })
      setBusy(false)
      return
    }
    if (result.ok) {
      setToken('')
      const key = result.tokenAccepted === null ? 'unchecked' : result.tokenAccepted ? 'accepted' : 'refused'
      setMessage({ text: t(`settingsUi.rsshub.result.${key}`), tone: result.tokenAccepted === false ? 'error' : 'ok' })
      await router.invalidate()
    } else {
      setMessage({
        text: t(`settingsUi.rsshub.result.${result.error}`, { name: result.detail ?? '', detail: result.detail ?? '' }),
        tone: 'error',
      })
    }
    setBusy(false)
    await check()
  }

  async function stop() {
    if (!window.confirm(t('settingsUi.rsshub.stopConfirm'))) return
    setBusy(true)
    try {
      await removeRsshub()
    } catch (error) {
      console.error('Could not stop RSSHub', error)
    }
    setBusy(false)
    setMessage(null)
    await check()
  }

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border px-4 py-3">
        <StatusLine status={status} />
        <span className="flex-1" />
        <Button variant="outline" className="h-8 px-3 text-[13px]" onClick={() => setExpanded(true)}>
          <KeyRound aria-hidden="true" />
          {t('settingsUi.rsshub.changeToken')}
        </Button>
        <Button variant="ghost" className="h-8 px-2 text-[13px]" onClick={() => void check()}>
          <RefreshCw aria-hidden="true" />
          {t('settingsUi.rsshub.check')}
        </Button>
        {message && (
          <p role={message.tone === 'error' ? 'alert' : 'status'} className="w-full text-[13px] text-foreground">
            {message.text}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-4 rounded-lg border border-border p-4">
      <div>
        <h3 className="text-sm font-semibold">{t('settingsUi.rsshub.title')}</h3>
        <p className="mt-1 text-[13px] text-muted-foreground">{t('settingsUi.rsshub.intro')}</p>
      </div>

      <StatusLine status={status} />

      {status?.docker === 'ok' && (
        <>
          <details open className="group rounded-lg bg-surface px-4 py-3 text-[13px]">
            <summary className="cursor-pointer font-medium">{t('settingsUi.rsshub.howTo')}</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted-foreground">
              {translateList(locale, 'settingsUi.rsshub.steps').map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted-foreground">{t('settingsUi.rsshub.warning')}</p>
          </details>

          {otherRsshub && (
            <label className="flex items-center gap-2 text-[13px]">
              <Checkbox checked={replaceOther} onCheckedChange={(checked) => setReplaceOther(checked === true)} />
              {t('settingsUi.rsshub.replaceOther', { name: otherRsshub.name })}
            </label>
          )}

          <div className="flex flex-wrap items-end gap-2">
            <label className="grid min-w-64 flex-1 gap-1.5">
              <span className="text-[13px] font-medium">{t('settingsUi.rsshub.tokenLabel')}</span>
              <Input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={token}
                onChange={(event) => setToken(event.target.value)}
                className="h-9 font-mono text-xs"
              />
            </label>
            <Button className="h-9 px-3.5" disabled={!canLaunch} onClick={() => void launch()}>
              {busy ? <RefreshCw aria-hidden="true" className="animate-spin" /> : <Play aria-hidden="true" />}
              {status.container ? t('settingsUi.rsshub.relaunch') : t('settingsUi.rsshub.launch')}
            </Button>
            {status.container && (
              <Button variant="outline" className="h-9 px-3.5" disabled={busy} onClick={() => void stop()}>
                <Square aria-hidden="true" />
                {t('settingsUi.rsshub.stop')}
              </Button>
            )}
          </div>
          {busy && (
            <p role="status" className="text-xs text-muted-foreground">
              {t('settingsUi.rsshub.busy')}
            </p>
          )}
        </>
      )}

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={cn('text-[13px]', message.tone === 'error' ? 'font-medium text-[#B91C1C] dark:text-red-400' : 'text-foreground')}
        >
          {message.text}
        </p>
      )}

      {status && status.docker !== 'demo' && (
        <div className="flex gap-1">
          {configured && (
            <Button variant="ghost" className="h-8 px-2 text-[13px]" disabled={busy} onClick={() => setExpanded(false)}>
              {t('settingsUi.rsshub.hideForm')}
            </Button>
          )}
          <Button variant="ghost" className="h-8 px-2 text-[13px]" disabled={busy} onClick={() => void check()}>
            <RefreshCw aria-hidden="true" />
            {t('settingsUi.rsshub.check')}
          </Button>
        </div>
      )}
    </div>
  )
}

function StatusLine({ status }: { status: Status | null }) {
  const { t } = useI18n()
  let text: string
  let tone: 'ok' | 'idle' | 'error' = 'idle'
  if (!status) text = t('settingsUi.rsshub.status.loading')
  else if (status.docker !== 'ok') {
    text = t(`settingsUi.rsshub.status.${status.docker}`)
    tone = status.docker === 'demo' ? 'idle' : 'error'
  } else if (status.container === 'running' && status.reachable) {
    text = t('settingsUi.rsshub.status.running')
    tone = 'ok'
  } else if (status.portTakenBy && status.reachable && /rsshub/i.test(status.portTakenBy.image)) {
    text = t('settingsUi.rsshub.status.runningOther', { name: status.portTakenBy.name })
    tone = 'ok'
  } else if (status.container) {
    text = t('settingsUi.rsshub.status.stuck', { state: status.container })
    tone = 'error'
  } else if (status.portTakenBy) {
    text = /rsshub/i.test(status.portTakenBy.image)
      ? t('settingsUi.rsshub.status.portTaken', { name: status.portTakenBy.name })
      : t('settingsUi.rsshub.status.portTakenOther', { name: status.portTakenBy.name })
    tone = /rsshub/i.test(status.portTakenBy.image) ? 'idle' : 'error'
  } else text = t('settingsUi.rsshub.status.absent')

  return (
    <p role="status" className={cn('flex items-center gap-2 text-[13px]', tone === 'error' ? 'font-medium text-[#B91C1C] dark:text-red-400' : 'text-muted-foreground')}>
      <span
        aria-hidden="true"
        className={cn('size-[7px] shrink-0 rounded-full', tone === 'ok' ? 'bg-emerald-500' : tone === 'error' ? 'bg-red-500' : 'bg-zinc-400')}
      />
      {text}
    </p>
  )
}
