import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog'
import { X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { useI18n } from '@/i18n/i18n-provider'
import { previewBacklogCleanup, runBacklogCleanup, undoBacklogCleanup } from '@/server/backlog.functions'

const SCORES = ['30', '40', '50', '60', '70', '80', '90'] as const
const DAYS = ['1', '2', '3', '7', '14', '30'] as const

export type CleanupKind = 'all' | 'article' | 'x'

/** Marks read, in one go, every unread item or those below a score or older than a number of days. */
export function BacklogCleanup({
  open,
  onOpenChange,
  onCleaned,
  initialKind,
}: {
  open: boolean
  /** The list's type filter, picked again each time the dialog opens. */
  initialKind: CleanupKind
  onOpenChange: (open: boolean) => void
  /** The items marked read, or put back to unread with `undone`. */
  onCleaned: (itemIds: string[], undone: boolean) => void
}) {
  const { t } = useI18n()
  const [byScore, setByScore] = useState(true)
  const [score, setScore] = useState<(typeof SCORES)[number]>('80')
  const [byAge, setByAge] = useState(false)
  const [days, setDays] = useState<(typeof DAYS)[number]>('3')
  const [kind, setKind] = useState<CleanupKind>(initialKind)
  const [everything, setEverything] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const scoreId = useId()
  const daysId = useId()
  const rule = {
    belowScore: byScore ? Number(score) : null,
    olderThanDays: byAge ? Number(days) : null,
    kind: kind === 'all' ? null : kind,
    everything,
  }

  useEffect(() => {
    if (open) setKind(initialKind)
  }, [open, initialKind])

  useEffect(() => {
    if (!open) return
    let current = true
    setCount(null)
    previewBacklogCleanup({ data: rule })
      .then((result) => current && setCount(result.count))
      .catch((error: unknown) => console.error('Could not count the items to clean up', error))
    return () => {
      current = false
    }
    // The rule is rebuilt on each render from these values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, byScore, score, byAge, days, kind, everything])

  async function clean() {
    setBusy(true)
    try {
      const { itemIds, at } = await runBacklogCleanup({ data: rule })
      onCleaned(itemIds, false)
      onOpenChange(false)
      toast.success(itemIds.length === 1 ? t('listUi.cleanup.doneOne') : t('listUi.cleanup.done', { count: itemIds.length }), {
        id: `cleanup-${at}`,
        action: { label: t('listUi.cleanup.undo'), onAction: () => void undo(itemIds, at) },
      })
    } catch (error) {
      console.error('Could not clean up the backlog', error)
      toast.error(t('listUi.cleanup.error'))
    } finally {
      setBusy(false)
    }
  }

  async function undo(itemIds: string[], at: string) {
    try {
      await undoBacklogCleanup({ data: { at } })
    } catch (error) {
      console.error('Could not undo the cleanup', error)
      toast.error(t('listUi.cleanup.undoError'))
      return
    }
    onCleaned(itemIds, true)
    toast.dismiss(`cleanup-${at}`)
    toast(t('listUi.cleanup.undone'))
  }

  const nothing = !everything && !byScore && !byAge
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 z-40 bg-black/30 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogContent className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-background p-5 text-foreground transition-[opacity,scale] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
        <DialogTitle className="pr-8 text-base font-semibold">{t('listUi.cleanup.title')}</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted-foreground">{t('listUi.cleanup.intro')}</DialogDescription>

        <div className="mt-4 grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span aria-hidden="true" className="text-sm font-medium">
              {t('listUi.cleanup.kind')}
            </span>
            <SegmentedControl
              aria-label={t('listUi.cleanup.kind')}
              value={kind}
              onValueChange={setKind}
              options={[
                { value: 'all', label: t('session.all') },
                { value: 'article', label: t('session.articles') },
                { value: 'x', label: t('listUi.cleanup.xPosts') },
              ]}
            />
          </div>
          <SegmentedControl
            aria-label={t('listUi.cleanup.scope')}
            value={everything ? 'everything' : 'rules'}
            onValueChange={(value) => setEverything(value === 'everything')}
            options={[
              { value: 'rules', label: t('listUi.cleanup.byRules') },
              { value: 'everything', label: t('listUi.cleanup.everything') },
            ]}
            className="w-full [&>:not(:first-child)]:flex-1"
          />
          {!everything && (
          <>
          <div className="grid gap-1.5 rounded-lg border border-border p-3">
            <div className="flex items-center gap-3">
              <label className="flex flex-1 items-center gap-2.5 text-sm font-medium">
                <Checkbox checked={byScore} onCheckedChange={(checked) => setByScore(checked === true)} />
                {t('listUi.cleanup.belowScore')}
              </label>
              <Select id={scoreId} aria-label={t('listUi.cleanup.scoreLabel')} value={score} onChange={setScore} disabled={!byScore} options={SCORES.map((value) => ({ value, label: value }))} className="w-20" />
            </div>
            <p className="pl-6.5 text-xs text-muted-foreground">{t('listUi.cleanup.belowScoreHint')}</p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border p-3">
            <label className="flex flex-1 items-center gap-2.5 text-sm font-medium">
              <Checkbox checked={byAge} onCheckedChange={(checked) => setByAge(checked === true)} />
              {t('listUi.cleanup.olderThan')}
            </label>
            <Select
              id={daysId}
              aria-label={t('listUi.cleanup.daysLabel')}
              value={days}
              onChange={setDays}
              disabled={!byAge}
              options={DAYS.map((value) => ({ value, label: Number(value) === 1 ? t('listUi.cleanup.oneDay') : t('listUi.cleanup.days', { count: value }) }))}
              className="w-28"
            />
          </div>
          </>
          )}
        </div>

        <p role="status" className="mt-4 text-sm text-muted-foreground">
          {nothing
            ? t('listUi.cleanup.pickRule')
            : count === null
              ? t('listUi.cleanup.counting')
              : count === 0
                ? t('listUi.cleanup.none')
                : count === 1
                  ? t('listUi.cleanup.willMarkOne')
                  : t('listUi.cleanup.willMark', { count })}
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <DialogClose render={<Button variant="outline" className="h-9 px-3.5" />}>{t('listUi.cancel')}</DialogClose>
          <Button className="h-9 px-3.5" disabled={nothing || !count || busy} onClick={() => void clean()}>
            {t('listUi.cleanup.confirm')}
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
