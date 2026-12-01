import { useI18n } from '@/i18n/i18n-provider'
import type { ItemView } from '@/lib/item-view'
import { cn } from '@/lib/utils'

/** One segment per item, as wide as its reading time. Click to jump to it. */
export function SessionProgress({
  items,
  current,
  onSelect,
}: {
  items: ItemView[]
  current: number
  onSelect: (index: number) => void
}) {
  const { t } = useI18n()
  return (
    <nav aria-label={t('sessionUi.progressLabel')} className="flex gap-1">
      {items.map((item, index) => {
        const state = index === current ? 'current' : item.action || index < current ? 'done' : 'todo'
        return (
          <button
            key={item.id}
            type="button"
            aria-label={t('sessionUi.segmentLabel', { n: index + 1, title: item.title })}
            aria-current={index === current ? 'step' : undefined}
            onClick={() => onSelect(index)}
            style={{ flexGrow: Math.max(1, item.readingMinutes) }}
            className="group flex h-6 min-w-3 basis-0 items-center rounded outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span
              className={cn(
                'h-1.5 w-full rounded-full transition-colors',
                state === 'current' && 'bg-primary',
                state === 'done' && 'bg-[#93C5FD] dark:bg-blue-900',
                state === 'todo' && 'bg-border group-hover:bg-muted-foreground/40',
              )}
            />
          </button>
        )
      })}
    </nav>
  )
}
