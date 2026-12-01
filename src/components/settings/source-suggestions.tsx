import { Check, Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import { useI18n } from '@/i18n/i18n-provider'
import { shortDate } from '@/lib/format'
import {
  adoptSourceSuggestion,
  dismissSourceSuggestion,
  getSuggestions,
  requestSuggestions,
  undoSourceAdoption,
} from '@/server/discovery.functions'

type SuggestionsState = Awaited<ReturnType<typeof getSuggestions>>
type Suggestion = SuggestionsState['pending'][number]

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** AI-suggested feeds, each already checked to be live; adopting one puts it on trial. */
export function SourceSuggestions({
  onAdopted,
  onCountChange,
}: {
  onAdopted: () => void
  onCountChange?: (count: number) => void
}) {
  const { t, locale } = useI18n()
  const [state, setState] = useState<SuggestionsState | null>(null)
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const [adopted, setAdopted] = useState<ReadonlySet<string>>(new Set())

  async function load() {
    try {
      setState(await getSuggestions())
    } catch (error) {
      console.error('Could not load the suggestions', error)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function search() {
    setSearching(true)
    setMessage(null)
    try {
      const { added } = await requestSuggestions()
      if (added === 0) setMessage({ text: t('discovery.noneFound'), tone: 'ok' })
    } catch (error) {
      console.error('Could not find suggestions', error)
      setMessage({ text: t('discovery.error'), tone: 'error' })
    }
    await load()
    setSearching(false)
  }

  function markAdopted(id: string, on: boolean) {
    setAdopted((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  // The card stays, greyed out, so the adoption can be taken back from it or from the toast.
  async function adopt(suggestion: Suggestion) {
    markAdopted(suggestion.id, true)
    try {
      await adoptSourceSuggestion({ data: { id: suggestion.id } })
    } catch (error) {
      console.error('Could not adopt the suggestion', error)
      markAdopted(suggestion.id, false)
      toast.error(t('discovery.adoptError', { name: suggestion.name }))
      return
    }
    toast.success(t('discovery.adopted', { name: suggestion.name }), {
      id: `adopt-${suggestion.id}`,
      action: { label: t('discovery.undo'), onAction: () => undo(suggestion) },
    })
    onAdopted()
  }

  async function undo(suggestion: Suggestion) {
    try {
      await undoSourceAdoption({ data: { id: suggestion.id } })
    } catch (error) {
      console.error('Could not undo the adoption', error)
      toast.error(t('discovery.undoError'))
      return
    }
    markAdopted(suggestion.id, false)
    toast.dismiss(`adopt-${suggestion.id}`)
    toast(t('discovery.undone', { name: suggestion.name }))
    onAdopted()
  }

  async function dismiss(suggestion: Suggestion) {
    setState((current) => current && { ...current, pending: current.pending.filter((entry) => entry.id !== suggestion.id) })
    await dismissSourceSuggestion({ data: { id: suggestion.id } })
  }

  const pending = state?.pending ?? []
  const count = pending.filter((suggestion) => !adopted.has(suggestion.id)).length

  useEffect(() => {
    onCountChange?.(count)
  }, [count, onCountChange])
  const busy = searching || state?.running === true

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted-foreground">{t('discovery.intro')}</p>
        </div>
        <Button variant="outline" className="h-9 px-3" disabled={busy || state?.demo} onClick={() => search()}>
          <Sparkles aria-hidden="true" className={busy ? 'animate-pulse' : undefined} />
          {t('discovery.propose')}
        </Button>
      </div>

      {busy && (
        <p role="status" className="text-[13px] text-muted-foreground">
          {t('discovery.proposing')}
        </p>
      )}
      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={message.tone === 'error' ? 'text-[13px] font-medium text-[#B91C1C] dark:text-red-400' : 'text-[13px] text-foreground'}
        >
          {message.text}
        </p>
      )}

      {pending.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {pending.map((suggestion) => (
            <li
              key={suggestion.id}
              data-adopted={adopted.has(suggestion.id) ? '' : undefined}
              className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3 transition-colors data-adopted:bg-muted/50"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">{suggestion.name}</p>
                <a
                  href={suggestion.siteUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="block truncate font-mono text-[11px] text-muted-foreground hover:underline"
                >
                  {hostOf(suggestion.siteUrl)}
                </a>
              </div>
              <p className="flex-1 text-[13px] text-muted-foreground">{suggestion.reason}</p>
              <div className="flex gap-2">
                {adopted.has(suggestion.id) ? (
                  <>
                    <Button disabled className="h-8 px-3 text-[13px] disabled:opacity-60">
                      <Check aria-hidden="true" />
                      {t('discovery.adoptedShort')}
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-8 px-2.5 text-[13px]"
                      aria-label={t('discovery.undoAria', { name: suggestion.name })}
                      onClick={() => undo(suggestion)}
                    >
                      <RotateCcw aria-hidden="true" />
                      {t('discovery.undo')}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      className="h-8 px-3 text-[13px]"
                      aria-label={t('discovery.adoptAria', { name: suggestion.name })}
                      onClick={() => adopt(suggestion)}
                    >
                      <Plus aria-hidden="true" />
                      {t('discovery.adopt')}
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-8 px-2.5 text-[13px]"
                      aria-label={t('discovery.dismissAria', { name: suggestion.name })}
                      onClick={() => dismiss(suggestion)}
                    >
                      <X aria-hidden="true" />
                      {t('discovery.dismiss')}
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        state &&
        !busy && (
          <p className="text-[13px] text-muted-foreground">
            {state.demo ? t('discovery.demo') : state.lastRunAt ? t('discovery.empty') : t('discovery.never')}
          </p>
        )
      )}
      {state?.lastRunAt && (
        <p className="text-xs text-muted-foreground">{t('discovery.lastRun', { date: shortDate(state.lastRunAt, locale) })}</p>
      )}
    </div>
  )
}
