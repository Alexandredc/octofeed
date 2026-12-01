import { ArrowUpRight, Check, RotateCcw, X } from 'lucide-react'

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
  onOpenOriginal,
}: {
  item: ItemView | null
  now: Date
  onClose: () => void
  onToggleRead: (item: ItemView) => void
  onOpenOriginal: (item: ItemView) => void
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
              {item.kind === 'x' ? <XCard item={item} now={now} /> : <ArticleCard item={item} now={now} />}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
              <Button variant="outline" className="h-10 px-3.5" onClick={() => onToggleRead(item)}>
                {item.action ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
                {item.action ? t('listUi.markUnread') : t('listUi.markRead')}
              </Button>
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
