import { Loader2, Play, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { CATEGORY_IDS } from '@/db/types'
import type { CategoryId, MatinalCast } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { CAST_VOICES, castVoice, resolveCast } from '@/lib/matinal-cast'
import type { CastProvider } from '@/lib/matinal-cast'
import { previewVoice } from '@/server/matinal.functions'
import { Field, SwitchRow } from './fields'

/** Host and columnists of the matinal on a speech API, each voice with a short sample. */
export function MatinalCastSettings({
  provider,
  cast: saved,
  onChange,
}: {
  provider: CastProvider
  cast: MatinalCast | undefined
  onChange: (cast: MatinalCast) => void
}) {
  const { t } = useI18n()
  const cast = resolveCast(provider, saved)
  const value: MatinalCast = {
    host: cast.host.id,
    perTopic: cast.perTopic,
    topics: Object.fromEntries(CATEGORY_IDS.map((category) => [category, cast.topics[category].id])),
  }
  const options = CAST_VOICES[provider].map((voice) => ({
    value: voice.id,
    label: `${voice.name} · ${t(`matinal.tones.${voice.tone}`)}`,
  }))
  const preview = usePreview(provider)

  return (
    <div className="grid gap-4">
      <Field label={t('matinal.cast.host')} hint={t('matinal.cast.hostHint')}>
        {({ id, describedBy }) => (
          <div className="flex items-center gap-2">
            <Select id={id} describedBy={describedBy} value={value.host} onChange={(host) => onChange({ ...value, host })} options={options} className="max-w-72" />
            <PreviewButton preview={preview} voice={value.host} />
          </div>
        )}
      </Field>
      <SwitchRow
        label={t('matinal.cast.perTopic')}
        description={t('matinal.cast.perTopicHint')}
        checked={value.perTopic}
        onCheckedChange={(perTopic) => onChange({ ...value, perTopic })}
      />
      {value.perTopic && (
        <ul aria-label={t('matinal.cast.columnists')} className="grid gap-2 rounded-lg border border-border p-3">
          {CATEGORY_IDS.map((category: CategoryId) => {
            const voice = value.topics[category]!
            const sameAsHost = voice === value.host
            return (
              <li key={category} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:grid-cols-[10rem_minmax(0,18rem)_auto]">
                <span className="text-[13px] font-medium max-sm:col-span-2">{t(`categories.${category}`)}</span>
                <Select
                  aria-label={t('matinal.cast.columnistFor', { topic: t(`categories.${category}`) })}
                  value={voice}
                  onChange={(next) => onChange({ ...value, topics: { ...value.topics, [category]: next } })}
                  options={options}
                />
                <PreviewButton preview={preview} voice={voice} />
                {sameAsHost && <span className="text-xs text-muted-foreground sm:col-start-2">{t('matinal.cast.hostCovers')}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

type Preview = ReturnType<typeof usePreview>

function usePreview(provider: CastProvider) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => () => audio.current?.pause(), [])

  async function toggle(voice: string) {
    audio.current?.pause()
    if (playing === voice) {
      setPlaying(null)
      return
    }
    setPlaying(null)
    setFailed(null)
    setLoading(voice)
    try {
      const sample = await previewVoice({ data: { provider, voice } })
      const element = new Audio(`data:${sample.mimeType};base64,${sample.audio}`)
      element.onended = () => setPlaying(null)
      audio.current = element
      await element.play()
      setPlaying(voice)
    } catch (error) {
      console.error('Could not play the voice sample', error)
      setFailed(voice)
    } finally {
      setLoading(null)
    }
  }

  return { provider, playing, loading, failed, toggle }
}

function PreviewButton({ preview, voice }: { preview: Preview; voice: string }) {
  const { t } = useI18n()
  const name = castVoice(preview.provider, voice)?.name ?? voice
  const playing = preview.playing === voice
  return (
    <span className="flex items-center gap-1.5">
      <Button
        variant="outline"
        size="icon"
        className="size-9 shrink-0"
        aria-label={playing ? t('matinal.cast.stopPreview') : t('matinal.cast.preview', { name })}
        title={playing ? t('matinal.cast.stopPreview') : t('matinal.cast.preview', { name })}
        disabled={preview.loading !== null && preview.loading !== voice}
        onClick={() => void preview.toggle(voice)}
      >
        {preview.loading === voice ? <Loader2 aria-hidden="true" className="animate-spin" /> : playing ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>
      {preview.failed === voice && <span role="status" className="text-xs text-destructive">{t('matinal.cast.previewFailed')}</span>}
    </span>
  )
}
