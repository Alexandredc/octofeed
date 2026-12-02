import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/react/slider'
import { ArrowUpRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import type { MatinalContextValue } from './matinal-context'

export function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function PlayButton({ player, className }: { player: MatinalContextValue; className?: string }) {
  const { t } = useI18n()
  return (
    <Button
      aria-label={player.playing ? t('matinal.pause') : t('matinal.play')}
      onClick={player.toggle}
      className={cn('size-11 shrink-0 rounded-full p-0', className)}
    >
      {player.playing ? <Pause aria-hidden="true" className="size-5" /> : <Play aria-hidden="true" className="size-5 translate-x-px" />}
    </Button>
  )
}

export function TransportButtons({ player, className }: { player: MatinalContextValue; className?: string }) {
  const { t } = useI18n()
  const last = (player.matinal?.chapters.length ?? 1) - 1
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button variant="ghost" size="icon" aria-label={t('matinal.previous')} disabled={player.chapter === 0} onClick={() => player.goTo(player.chapter - 1)}>
        <SkipBack aria-hidden="true" />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t('matinal.next')} disabled={player.chapter >= last} onClick={() => player.goTo(player.chapter + 1)}>
        <SkipForward aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        className="h-8 min-w-12 px-2 text-xs tabular-nums"
        aria-label={t('matinal.speed', { speed: player.speed })}
        onClick={player.cycleSpeed}
      >
        {player.speed}×
      </Button>
    </div>
  )
}

export function SeekBar({ player }: { player: MatinalContextValue }) {
  const { t } = useI18n()
  const { position, duration } = player
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
      <span className="w-10 text-right">{clock(position)}</span>
      <Slider
        value={Math.min(position, duration || 0)}
        min={0}
        max={Math.max(duration, 1)}
        step={1}
        format={(value) => clock(value)}
        onValueChange={(value) => player.seek(Array.isArray(value) ? (value[0] ?? 0) : value)}
        className="flex-1"
      >
        <SliderControl className="flex h-6 cursor-pointer items-center">
          <SliderTrack className="relative h-1 w-full rounded-full bg-muted">
            <SliderIndicator className="h-full rounded-full bg-primary" />
            <SliderThumb
              aria-label={t('matinal.position')}
              className="size-3.5 rounded-full border-2 border-primary bg-background has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
            />
          </SliderTrack>
        </SliderControl>
      </Slider>
      <span className="w-10">{clock(duration)}</span>
    </div>
  )
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function ChapterList({ player, className }: { player: MatinalContextValue; className?: string }) {
  const { t } = useI18n()
  const chapters = player.matinal?.chapters ?? []
  return (
    <ol className={cn('grid grid-cols-[minmax(0,1fr)] gap-0.5', className)}>
      {chapters.map((entry, index) => {
        const current = index === player.chapter
        return (
          <li key={`${index}-${entry.itemId ?? 'host'}`} className={cn('min-w-0 rounded-md', current && 'bg-brand-soft')}>
            <button
              type="button"
              aria-current={current ? 'true' : undefined}
              onClick={() => player.goTo(index, true)}
              className={cn(
                'flex w-full min-w-0 items-start gap-2 rounded-md px-2 pt-2 text-left text-[13px] outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50',
                entry.url ? 'pb-1' : 'pb-2',
                current ? 'font-semibold text-brand-soft-foreground' : 'text-foreground',
              )}
            >
              <span className="w-5 shrink-0 text-xs leading-5 text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="line-clamp-2 min-w-0 flex-1 leading-5">{player.chapterLabel(index)}</span>
              <span className="shrink-0 text-xs leading-5 font-normal text-muted-foreground tabular-nums">{clock(entry.seconds)}</span>
            </button>
            {(entry.url || entry.speaker) && (
              <div className="mb-1.5 ml-9 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                {entry.speaker && <span className="shrink-0 font-medium">{t('matinal.with', { name: entry.speaker })}{entry.url ? ' ·' : ''}</span>}
                {entry.url && <SourceLink url={entry.url} title={entry.title} sourceName={entry.sourceName ?? null} />}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function SourceLink({ url, title, sourceName }: { url: string; title: string; sourceName: string | null }) {
  const { t } = useI18n()
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      title={t('matinal.openItem', { title })}
      className="inline-flex min-w-0 items-center gap-1 rounded outline-none hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="truncate">
        {sourceName ? `${sourceName} · ` : ''}
        {domainOf(url)}
      </span>
      <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  )
}

export function MatinalSummary({ player, short = false }: { player: MatinalContextValue; short?: boolean }) {
  const { t } = useI18n()
  const chapters = player.matinal?.chapters ?? []
  const totalSeconds = chapters.reduce((sum, entry) => sum + entry.seconds, 0)
  const topics = chapters.filter((entry) => entry.itemId !== null).length
  const minutes = Math.max(1, Math.round(totalSeconds / 60))
  return <>{short ? t('app.minutesShort', { n: minutes }) : t('matinal.summary', { topics, minutes })}</>
}
