import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from '@ui-sdk/react/drawer'
import { ChevronDown, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import type { MatinalContextValue } from './matinal-context'
import { ChapterList, MatinalSummary, PlayButton, SeekBar } from './matinal-controls'

/** On a phone, the header's matinal opens a full-screen player with its chapters; wider screens keep the popover. */
export function MobilePlayer({ player, children }: { player: MatinalContextValue; children: ReactNode }) {
  const total = player.matinal?.chapters.length ?? 0
  const label = player.chapterLabel(player.chapter)
  return (
    <Drawer side="bottom">
      <DrawerTrigger className="flex h-full min-w-0 items-center gap-1.5 rounded-r-full pr-2 pl-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:hidden">
        {children}
      </DrawerTrigger>
      <DrawerBackdrop className="fixed inset-0 z-40 bg-black/30" />
      <DrawerContent
        initialFocus="content"
        className="fixed inset-x-0 bottom-0 z-50 flex h-dvh flex-col bg-background pt-[env(safe-area-inset-top)] outline-none"
      >
        <FullPlayer player={player} total={total} label={label} />
      </DrawerContent>
    </Drawer>
  )
}

function FullPlayer({ player, total, label }: { player: MatinalContextValue; total: number; label: string }) {
  const { t } = useI18n()
  const speaker = player.matinal?.chapters[player.chapter]?.speaker
  return (
    <>
      <div className="flex items-center gap-2 px-2 py-2">
        <DrawerClose render={<Button variant="ghost" size="icon" className="size-11" aria-label={t('matinal.closePlayer')} />}>
          <ChevronDown aria-hidden="true" className="size-6" />
        </DrawerClose>
        <div className="min-w-0 flex-1 text-center">
          <DrawerTitle className="text-sm font-semibold">{t('matinal.title')}</DrawerTitle>
          <p className="text-xs text-muted-foreground">
            <MatinalSummary player={player} />
          </p>
        </div>
        <span aria-hidden="true" className="size-11 shrink-0" />
      </div>

      <div className="px-5 pt-4">
        <p className="text-xs font-medium text-muted-foreground">{t('matinal.chapterOf', { current: player.chapter + 1, total })}</p>
        <p aria-live="polite" className="mt-1 line-clamp-3 text-xl leading-snug font-semibold">
          {label}
        </p>
        {speaker && <p className="mt-1 text-sm text-muted-foreground">{t('matinal.with', { name: speaker })}</p>}
        <div className="mt-4">
          <SeekBar player={player} />
        </div>
        <div className="mt-2 flex items-center justify-center gap-6">
          <Button variant="ghost" size="icon" className="size-12" aria-label={t('matinal.previous')} disabled={player.chapter === 0} onClick={() => player.goTo(player.chapter - 1)}>
            <SkipBack aria-hidden="true" className="size-6" />
          </Button>
          <PlayButton player={player} className="size-16 [&_svg]:size-7" />
          <Button variant="ghost" size="icon" className="size-12" aria-label={t('matinal.next')} disabled={player.chapter >= total - 1} onClick={() => player.goTo(player.chapter + 1)}>
            <SkipForward aria-hidden="true" className="size-6" />
          </Button>
        </div>
        <div className="mt-1 flex justify-center">
          <Button variant="ghost" className="h-11 min-w-12 px-3 text-sm tabular-nums" aria-label={t('matinal.speed', { speed: player.speed })} onClick={player.cycleSpeed}>
            {player.speed}×
          </Button>
        </div>
      </div>

      <p className="mt-2 border-t border-border px-5 pt-3 text-xs font-medium text-muted-foreground">{t('matinal.chapters')}</p>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-1 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <ChapterList player={player} className="[&_button]:min-h-11 [&_button]:text-sm" />
        <Button variant="ghost" className="mt-2 h-11 px-2 text-sm text-muted-foreground" onClick={() => void player.prepare()}>
          <RotateCcw aria-hidden="true" />
          {t('matinal.remake')}
        </Button>
      </div>
    </>
  )
}
