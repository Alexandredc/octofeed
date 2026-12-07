import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { Link } from '@tanstack/react-router'
import { ChevronDown, Headphones, Loader2, RotateCcw, Settings, X } from 'lucide-react'

import { Button, buttonVariants } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import { useMatinal } from './matinal-context'
import type { MatinalContextValue } from './matinal-context'
import { MobilePlayer } from './mobile-player'
import { ChapterList, MatinalSummary, PlayButton, SeekBar, TransportButtons } from './matinal-controls'

type MatinalErrorCode = 'no-items' | 'no-key' | 'quota' | 'timeout' | 'interrupted'
const KNOWN_ERRORS = new Set<string>(['no-items', 'no-key', 'quota', 'timeout', 'interrupted'] satisfies MatinalErrorCode[])

/** The matinal lives in the header: prepare it, play it, and keep listening on every page. */
export function HeaderPlayer() {
  const { t } = useI18n()
  const player = useMatinal()
  if (!player) return null
  const { matinal, preparing } = player
  const ready = matinal?.status === 'ready' && !preparing ? matinal : null
  const total = ready?.chapters.length ?? 0
  const progress = player.duration > 0 ? Math.min(1, player.position / player.duration) : 0

  const subtitle = preparing
    ? t('matinal.preparingShort')
    : ready
      ? player.active
        ? `${player.chapter + 1}/${total} · ${player.chapterLabel(player.chapter)}`
        : null
      : matinal?.status === 'error'
        ? matinal.error === 'quota'
          ? t('matinal.quotaShort')
          : t('matinal.errorShort')
        : t('matinal.notReady')

  const label = (
    <>
      <span className="flex w-max min-w-0 flex-col leading-tight max-w-[min(220px,40vw)]">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold">
          {t('matinal.short')}
          {ready && !player.active && (
            <span className="text-xs font-normal text-muted-foreground">
              · <MatinalSummary player={player} short />
            </span>
          )}
          {player.playing && <Equalizer />}
        </span>
        {subtitle && <span className="truncate text-[11px] text-muted-foreground">{subtitle}</span>}
      </span>
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </>
  )

  return (
    <div
      role="group"
      aria-label={t('matinal.label')}
      data-tour="matinal"
      className={cn(
        'relative flex h-10 items-center gap-1 overflow-hidden rounded-full border pl-1 transition-colors',
        player.active
          ? 'border-brand-soft-foreground/25 bg-brand-soft has-[[data-slot=popover-trigger]:hover]:bg-[color-mix(in_oklch,var(--brand-soft),var(--foreground)_6%)] has-[[data-slot=popover-trigger][data-open]]:bg-[color-mix(in_oklch,var(--brand-soft),var(--foreground)_6%)]'
          : 'border-border bg-card has-[[data-slot=popover-trigger]:hover]:bg-muted has-[[data-slot=popover-trigger][data-open]]:bg-muted',
      )}
    >
      {ready && <PlayButton player={player} className="size-8" />}
      <Popover presentation="auto">
        {/* Until it is ready, the icon opens the panel too. */}
        <PopoverTrigger
          className={cn(
            'flex h-full min-w-0 items-center gap-1.5 pr-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            ready ? 'rounded-r-full pl-1 max-sm:hidden' : '-ml-1 rounded-full pl-1',
          )}
        >
          {!ready && (
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
              {preparing ? <Loader2 className="size-4 animate-spin" /> : <Headphones className="size-4" />}
            </span>
          )}
          {label}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="z-50 w-[380px] max-w-[calc(100vw-32px)] rounded-xl border border-border bg-card p-3 text-card-foreground shadow-lg outline-none transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none"
        >
          <div className="flex items-start gap-2">
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
              <Headphones className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <PopoverTitle className="text-sm font-semibold">{t('matinal.title')}</PopoverTitle>
              <p className="text-xs text-muted-foreground">{ready ? <MatinalSummary player={player} /> : t('matinal.pitch')}</p>
            </div>
            <PopoverClose
              aria-label={t('matinal.closePanel')}
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X aria-hidden="true" className="size-4" />
            </PopoverClose>
          </div>
          {ready ? <ReadyPanel player={player} total={total} /> : <PreparePanel player={player} />}
        </PopoverContent>
      </Popover>
      {ready && <MobilePlayer player={player}>{label}</MobilePlayer>}
      {player.active && (
        <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-brand-soft-foreground/15">
          <span className="block h-full origin-left bg-primary transition-transform" style={{ transform: `scaleX(${progress})` }} />
        </span>
      )}
    </div>
  )
}

function ReadyPanel({ player, total }: { player: MatinalContextValue; total: number }) {
  const { t } = useI18n()
  return (
    <>
      <p className="mt-3 truncate text-[13px] font-medium" aria-live="polite">
        {t('matinal.chapterOf', { current: player.chapter + 1, total })} · {player.chapterLabel(player.chapter)}
      </p>
      <div className="mt-1">
        <SeekBar player={player} />
      </div>
      <div className="mt-1 flex items-center justify-between">
        <PlayButton player={player} className="size-10" />
        <TransportButtons player={player} />
      </div>
      <p className="mt-3 border-t border-border pt-2 text-xs font-medium text-muted-foreground">{t('matinal.chapters')}</p>
      <ChapterList player={player} className="scroll-thin mt-1 max-h-[min(340px,50dvh)] overflow-x-hidden overflow-y-auto overscroll-contain" />
      <div className="mt-2 border-t border-border pt-2">
        <Button variant="ghost" className="h-8 px-2 text-[13px] text-muted-foreground" onClick={() => void player.prepare()}>
          <RotateCcw aria-hidden="true" />
          {t('matinal.remake')}
        </Button>
      </div>
    </>
  )
}

function PreparePanel({ player }: { player: MatinalContextValue }) {
  const { t } = useI18n()
  const { matinal, preparing } = player
  const quota = matinal?.status === 'error' && matinal.error === 'quota'
  return (
    <div className="mt-3 grid gap-3">
      <p role="status" className="text-[13px] text-muted-foreground">
        {preparing
          ? t('matinal.preparing')
          : matinal?.status === 'error'
            ? t(`matinal.errors.${matinal.error && KNOWN_ERRORS.has(matinal.error) ? (matinal.error as MatinalErrorCode) : 'failed'}`, {
                provider: t(`matinal.providers.${matinal.voice === 'system' ? 'google' : matinal.voice}`),
              })
            : t('matinal.howItWorks')}
      </p>
      {!preparing && quota && matinal.voice === 'google' && <p className="text-[13px] text-muted-foreground">{t('matinal.quotaFreeTier')}</p>}
      {!preparing && quota && matinal.voice === 'azure' && <p className="text-[13px] text-muted-foreground">{t('matinal.quotaAzureFree')}</p>}
      {!preparing && quota && (
        <div className="flex flex-wrap gap-2">
          <PopoverClose render={<Link to="/settings" search={{ section: 'brief' }} />} className={cn(buttonVariants(), 'h-9 px-3.5')}>
            <Settings aria-hidden="true" />
            {t('matinal.changeVoice')}
          </PopoverClose>
          <Button variant="outline" className="h-9 px-3.5" onClick={() => void player.prepare()}>
            {t('matinal.retry')}
          </Button>
        </div>
      )}
      {!preparing && !quota && (
        <Button className="h-9 justify-self-start px-3.5" onClick={() => void player.prepare()}>
          <Headphones aria-hidden="true" />
          {matinal?.status === 'error' ? t('matinal.retry') : t('matinal.prepare')}
        </Button>
      )}
    </div>
  )
}

/** Three bars that bounce while the voice speaks. */
function Equalizer() {
  return (
    <span aria-hidden="true" className="flex h-3 items-end gap-px text-primary">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="w-0.5 origin-bottom animate-[equalizer_900ms_ease-in-out_infinite] rounded-full bg-current motion-reduce:animate-none"
          style={{ height: '100%', animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  )
}
