import { ArrowUpRight, Bookmark, Check, EyeOff, Plus, RotateCcw, X } from 'lucide-react'

import { useSummarizedItem } from '@/components/items/use-summarized-item'
import { ArticleCard } from '@/components/session/article-card'
import { XCard } from '@/components/session/x-card'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle } from '@ui-sdk/react/drawer'
import { useI18n } from '@/i18n/i18n-provider'
import type { ItemView } from '@/lib/item-view'

/** Side panel with the item's summary, opened from a row of the list. */
export function ItemPreview({
  item,
  now,
  onClose,
  onToggleRead,
  onToggleSaved,
  onOpenOriginal,
  onKeep,
  onSummarized,
  filterReason = null,
  topicToAdd = null,
  onAddTopic,
}: {
  item: ItemView | null
  now: Date
  onClose: () => void
  onToggleRead: (item: ItemView) => void
  onToggleSaved?: (item: ItemView) => void
  onOpenOriginal: (item: ItemView) => void
  onKeep?: (item: ItemView) => void
  /** The summary was written on the spot: the list can show it ready. */
  onSummarized?: (item: ItemView) => void
  /** Why the item is filtered out, when it is. */
  filterReason?: string | null
  /** A topic the reader could add so items like this one are kept. */
  topicToAdd?: string | null
  onAddTopic?: (label: string) => void
}) {
  const { t } = useI18n()

  return (
    <Drawer side="right" preventEdgeSwipe open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerBackdrop className="fixed inset-0 z-40 bg-black/30" />
      <DrawerContent className="z-50 flex h-full w-full flex-col border-l border-border bg-background sm:max-w-[720px]">
        {item && (
          <>
            <div className="flex items-center gap-2 border-b border-border px-4 py-3">
              <DrawerTitle className="text-sm font-semibold">{t('listUi.preview')}</DrawerTitle>
              <span className="flex-1" />
              <DrawerClose render={<Button variant="ghost" size="icon" aria-label={t('listUi.close')} />}>
                <X aria-hidden="true" />
              </DrawerClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-surface p-4">
              {filterReason && (
                <div className="mb-4 grid gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm">
                  <p className="flex gap-2.5 text-muted-foreground">
                    <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span>{filterReason}</span>
                  </p>
                  <div className="flex flex-wrap gap-2 pl-6.5">
                    {topicToAdd && onAddTopic && (
                      <Button className="h-8 px-3 text-[13px]" onClick={() => onAddTopic(topicToAdd)}>
                        <Plus aria-hidden="true" />
                        {t('listUi.addTopic', { topic: topicToAdd })}
                      </Button>
                    )}
                    {onKeep && (
                      <Button variant="outline" className="h-8 px-3 text-[13px]" onClick={() => onKeep(item)}>
                        {t('listUi.keepItem')}
                      </Button>
                    )}
                  </div>
                  {topicToAdd && <p className="pl-6.5 text-xs text-muted-foreground">{t('listUi.addTopicHint')}</p>}
                </div>
              )}
              <PreviewCard item={item} now={now} onSummarized={onSummarized} />
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
              <Button variant="outline" className="h-10 px-3.5" onClick={() => onToggleRead(item)}>
                {item.action ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
                {item.action ? t('listUi.markUnread') : t('listUi.markRead')}
              </Button>
              {onToggleSaved && (
                <Button variant="outline" aria-pressed={item.savedAt !== null} className="h-10 px-3.5" onClick={() => onToggleSaved(item)}>
                  <Bookmark aria-hidden="true" className={item.savedAt !== null ? 'fill-current text-primary' : undefined} />
                  {item.savedAt !== null ? t('listUi.saved') : t('listUi.save')}
                </Button>
              )}
              <Button className="ml-auto h-10 px-3.5" onClick={() => onOpenOriginal(item)}>
                {item.kind === 'x' ? t('session.openX') : t('sessionUi.openOriginal')}
                <ArrowUpRight aria-hidden="true" />
              </Button>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function PreviewCard({ item, now, onSummarized }: { item: ItemView; now: Date; onSummarized?: (item: ItemView) => void }) {
  const { item: shown, status } = useSummarizedItem(item, onSummarized)
  if (!shown) return null
  return shown.kind === 'x' ? <XCard item={shown} now={now} summaryStatus={status} /> : <ArticleCard item={shown} now={now} summaryStatus={status} />
}
