import { ArrowUpRight, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { VoiceKeyProvider } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { addVoiceKeyValue, removeVoiceKeyValue, renameVoiceKeyLabel } from '@/server/api-keys.functions'
import type { VoiceKey } from '@/server/secrets/api-keys.server'
import { KEY_PAGES } from './api-key-field'

export type VoiceKeyLists = Awaited<ReturnType<typeof addVoiceKeyValue>>

/** Every key of one speech API, named, in the order the matinal tries them when a quota runs out. */
export function VoiceKeys({
  provider,
  keys,
  onChange,
}: {
  provider: VoiceKeyProvider
  keys: VoiceKey[]
  onChange: (lists: VoiceKeyLists) => void
}) {
  const { t } = useI18n()
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const providerName = t(`settingsUi.apiKeys.names.${provider}`)
  const nameOf = (key: VoiceKey, index: number) =>
    key.label || (key.id === 'main' ? t('settingsUi.voiceKeys.mainName') : t('settingsUi.voiceKeys.defaultName', { n: index + 1 }))

  async function run(action: () => Promise<VoiceKeyLists>) {
    setError(null)
    try {
      onChange(await action())
      return true
    } catch (failure) {
      console.error('Could not update the voice keys', failure)
      setError(t('settingsUi.apiKeys.error'))
      return false
    }
  }

  return (
    <div className="grid max-w-xl gap-2">
      <div className="flex items-center gap-3">
        <h3 className="text-[13px] font-medium">{t('settingsUi.voiceKeys.title', { name: providerName })}</h3>
        <a
          href={KEY_PAGES[provider]}
          target="_blank"
          rel="noreferrer noopener"
          className="ml-auto inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
        >
          {t('settingsUi.apiKeys.getKey')}
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </a>
      </div>

      {keys.length > 0 && (
        <ol aria-label={t('settingsUi.voiceKeys.title', { name: providerName })} className="grid divide-y divide-border rounded-lg border border-border bg-background">
          {keys.map((key, index) => (
            <KeyRow
              key={key.id}
              name={nameOf(key, index)}
              entry={key}
              position={index}
              onRename={(label) => run(() => renameVoiceKeyLabel({ data: { provider, id: key.id, label } }))}
              onRemove={() => {
                if (!window.confirm(t('settingsUi.voiceKeys.removeConfirm', { name: nameOf(key, index) }))) return
                void run(() => removeVoiceKeyValue({ data: { provider, id: key.id } }))
              }}
            />
          ))}
        </ol>
      )}

      {keys.length === 0 || adding ? (
        <AddKeyForm
          provider={provider}
          defaultName={keys.length === 0 ? t('settingsUi.voiceKeys.mainName') : t('settingsUi.voiceKeys.defaultName', { n: keys.length + 1 })}
          canCancel={keys.length > 0}
          onCancel={() => setAdding(false)}
          onAdd={async (label, value) => {
            const done = await run(() => addVoiceKeyValue({ data: { provider, label, key: value } }))
            if (done) setAdding(false)
            return done
          }}
        />
      ) : (
        <Button variant="outline" className="h-9 justify-self-start px-3" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          {t('settingsUi.voiceKeys.addBackup')}
        </Button>
      )}

      <p className="text-xs text-muted-foreground">
        {t('settingsUi.voiceKeys.fallbackHint')} {provider === 'google' && t('settingsUi.voiceKeys.googleProjects')}
      </p>
      {error && (
        <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

function KeyRow({
  name,
  entry,
  position,
  onRename,
  onRemove,
}: {
  name: string
  entry: VoiceKey
  position: number
  onRename: (label: string) => Promise<boolean>
  onRemove: () => void
}) {
  const { t } = useI18n()
  const [renaming, setRenaming] = useState(false)
  const [label, setLabel] = useState(entry.label ?? '')
  const inputId = useId()

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
        <KeyRound className="size-4" />
      </span>
      {renaming ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void onRename(label).then((done) => done && setRenaming(false))
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            {t('settingsUi.voiceKeys.nameLabel')}
          </label>
          <Input id={inputId} value={label} maxLength={60} autoFocus onChange={(event) => setLabel(event.target.value)} className="h-8 min-w-0 flex-1 text-[13px]" />
          <Button type="submit" className="h-8 px-3 text-[13px]">
            {t('settingsUi.apiKeys.save')}
          </Button>
          <Button type="button" variant="ghost" className="h-8 px-2.5 text-[13px]" onClick={() => setRenaming(false)}>
            {t('settingsUi.apiKeys.cancel')}
          </Button>
        </form>
      ) : (
        <>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-foreground">
              <span className="truncate">{name}</span>
              <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground">
                {position === 0 ? t('settingsUi.voiceKeys.first') : t('settingsUi.voiceKeys.backup', { n: position })}
              </span>
            </p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-status-ok" />
              {entry.source === 'env' ? t('settingsUi.apiKeys.fromEnv', { hint: entry.hint }) : t('settingsUi.apiKeys.saved', { hint: entry.hint })}
            </p>
          </div>
          {entry.source === 'app' && (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground"
                aria-label={t('settingsUi.voiceKeys.rename', { name })}
                title={t('settingsUi.voiceKeys.rename', { name })}
                onClick={() => {
                  setLabel(entry.label ?? '')
                  setRenaming(true)
                }}
              >
                <Pencil aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-[#B91C1C] dark:hover:text-red-400"
                aria-label={t('settingsUi.voiceKeys.remove', { name })}
                title={t('settingsUi.voiceKeys.remove', { name })}
                onClick={onRemove}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  )
}

function AddKeyForm({
  provider,
  defaultName,
  canCancel,
  onCancel,
  onAdd,
}: {
  provider: VoiceKeyProvider
  defaultName: string
  canCancel: boolean
  onCancel: () => void
  onAdd: (label: string, value: string) => Promise<boolean>
}) {
  const { t } = useI18n()
  const [label, setLabel] = useState('')
  const [value, setValue] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const nameId = `voice-key-name-${provider}`
  const keyId = `voice-key-${provider}`

  return (
    <form
      className="grid gap-2 rounded-lg border border-dashed border-border p-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (value.trim().length < 8) {
          setTooShort(true)
          return
        }
        setTooShort(false)
        void onAdd(label.trim() || defaultName, value.trim()).then((done) => {
          if (!done) return
          setLabel('')
          setValue('')
        })
      }}
    >
      <div className="grid gap-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <div className="grid gap-1">
          <label htmlFor={nameId} className="text-xs font-medium text-muted-foreground">
            {t('settingsUi.voiceKeys.nameLabel')}
          </label>
          <Input id={nameId} value={label} maxLength={60} placeholder={defaultName} onChange={(event) => setLabel(event.target.value)} className="h-9 text-[13px]" />
        </div>
        <div className="grid gap-1">
          <label htmlFor={keyId} className="text-xs font-medium text-muted-foreground">
            {t('settingsUi.voiceKeys.keyLabel')}
          </label>
          <Input
            id={keyId}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('settingsUi.apiKeys.placeholder')}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-9 font-mono text-xs"
          />
        </div>
      </div>
      {tooShort && (
        <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-red-400">
          {t('settingsUi.apiKeys.tooShort')}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="h-9 px-3.5" disabled={value.trim().length === 0}>
          <Plus aria-hidden="true" />
          {t('settingsUi.voiceKeys.add')}
        </Button>
        {canCancel && (
          <Button type="button" variant="ghost" className="h-9 px-3" onClick={onCancel}>
            {t('settingsUi.apiKeys.cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}
