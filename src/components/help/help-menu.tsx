import 'driver.js/dist/driver.css'

import { Link } from '@tanstack/react-router'
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog'
import { ArrowRight, CircleHelp, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import type { TranslationKey } from '@/i18n/messages'
import { CLI_COMMANDS, FEATURES, SHORTCUTS } from './features'
import type { Feature } from './features'
import { startTour, tourSeen } from './tour'

export { TOUR_SEEN_KEY } from './tour'

/** Lets the header and the session settle before the first visit's tour measures them. */
const FIRST_TOUR_DELAY_MS = 600

/** The help button of the header; it also starts the tour on the first visit. */
export function HelpMenu() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (tourSeen()) return
    const timer = setTimeout(() => void startTour(t), FIRST_TOUR_DELAY_MS)
    return () => clearTimeout(timer)
    // The tour starts once per page load, in the language of that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <Button
        data-tour="help"
        variant="ghost"
        size="icon"
        aria-label={t('help.open')}
        title={t('help.open')}
        onClick={() => setOpen(true)}
        className="size-9 shrink-0 text-muted-foreground"
      >
        <CircleHelp aria-hidden="true" className="size-[18px]" />
      </Button>
      <HelpDialog
        open={open}
        onOpenChange={setOpen}
        onStartTour={() => {
          setOpen(false)
          // Waits for the dialog to close so the tour can highlight the page behind it.
          setTimeout(() => void startTour(t), 250)
        }}
      />
    </>
  )
}

export function TerminalBlock() {
  const { t } = useI18n()
  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-100 dark:border-zinc-700">
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-zinc-800 px-3 py-2">
        <span className="size-2.5 rounded-full bg-zinc-700" />
        <span className="size-2.5 rounded-full bg-zinc-700" />
        <span className="size-2.5 rounded-full bg-zinc-700" />
      </div>
      <div className="scroll-thin overflow-x-auto px-3 py-2.5 font-mono text-[12.5px] leading-6">
        {CLI_COMMANDS.map((command) => (
          <div key={command} className="flex gap-2 whitespace-nowrap">
            <span aria-hidden="true" className="text-emerald-400 select-none">$</span>
            <code>octofeed {command}</code>
            <span className="text-zinc-400"># {t(`help.cli.${command}`)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ShortcutList() {
  const { t } = useI18n()
  return (
    <ul className="mt-2 grid gap-1.5">
      {SHORTCUTS.map((shortcut) => (
        <li key={shortcut.id} className="flex items-center gap-3 text-[13px] text-muted-foreground">
          <span className="flex w-16 shrink-0 gap-1">
            {shortcut.keys.map((key) => (
              <kbd key={key} className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-b-2 border-border bg-muted px-1.5 font-mono text-xs font-medium text-foreground">
                {key}
              </kbd>
            ))}
          </span>
          {t(`help.shortcuts.${shortcut.id}`)}
        </li>
      ))}
    </ul>
  )
}

function FeatureLink({ feature, onNavigate }: { feature: Feature; onNavigate: () => void }) {
  const { t } = useI18n()
  if (!feature.to) return null
  return (
    <Link
      to={feature.to}
      search={feature.section ? { section: feature.section } : undefined}
      onClick={onNavigate}
      className="inline-flex items-center gap-1 rounded text-[13px] font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {t(`help.features.${feature.id}.go` as TranslationKey)}
      <ArrowRight aria-hidden="true" className="size-3.5" />
    </Link>
  )
}

export function HelpDialog({
  open,
  onOpenChange,
  onStartTour,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onStartTour: () => void
}) {
  const { t } = useI18n()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 z-40 bg-black/30 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogContent className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[calc(100%-32px)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-border bg-background text-foreground transition-[opacity,scale] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
        <div className="border-b border-border p-5 pr-14">
          <DialogTitle className="text-base font-semibold">{t('help.title')}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">{t('help.intro')}</DialogDescription>
        </div>
        <ul className="scroll-thin grid gap-5 overflow-x-hidden overflow-y-auto overscroll-contain p-5">
          {FEATURES.map((feature) => (
            <li key={feature.id} className="flex min-w-0 gap-3">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-soft-foreground">
                <feature.Icon className="size-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">{t(`help.features.${feature.id}.title`)}</h3>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{t(`help.features.${feature.id}.text`)}</p>
                {feature.id === 'cli' && <TerminalBlock />}
                {feature.id === 'shortcuts' && <ShortcutList />}
                {feature.to && (
                  <div className="mt-1">
                    <FeatureLink feature={feature} onNavigate={() => onOpenChange(false)} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex justify-end border-t border-border p-4">
          <Button variant="outline" className="h-9 px-3.5" onClick={onStartTour}>
            {t('help.replayTour')}
          </Button>
        </div>
        <DialogClose
          aria-label={t('help.close')}
          className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X aria-hidden="true" className="size-4" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
