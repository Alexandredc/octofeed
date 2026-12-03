import { useEffect, useState } from 'react'

import type { ItemView } from '@/lib/item-view'
import { summarizeItemNow } from '@/server/item-summary.functions'

export type SummaryStatus = 'ready' | 'loading' | 'failed'
type Summary = Pick<ItemView, 'title' | 'tldr' | 'keyPoints' | 'whyForYou' | 'summarized'>

// Summaries written on demand during this visit, so going back to an item does not ask again.
const written = new Map<string, Summary>()

/** The item with its summary: written on the spot when it is opened before the queue got to it. */
export function useSummarizedItem(
  item: ItemView | null,
  onSummarized?: (item: ItemView) => void,
): { item: ItemView | null; status: SummaryStatus } {
  const [, setVersion] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)
  const id = item?.id ?? null
  const needed = item !== null && !item.summarized && !written.has(item.id)

  useEffect(() => {
    if (!needed || id === null) return
    let current = true
    setFailed(null)
    summarizeItemNow({ data: { itemId: id } })
      .then((view) => {
        if (!view?.summarized) throw new Error('No summary was written')
        written.set(id, { title: view.title, tldr: view.tldr, keyPoints: view.keyPoints, whyForYou: view.whyForYou, summarized: true })
        onSummarized?.(view)
        if (current) setVersion((version) => version + 1)
      })
      .catch((error: unknown) => {
        console.error('Could not summarise the item', error)
        if (current) setFailed(id)
      })
    return () => {
      current = false
    }
    // The callback is read when the summary arrives; a new one must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, needed])

  if (!item) return { item: null, status: 'ready' }
  const summary = written.get(item.id)
  if (summary) return { item: { ...item, ...summary }, status: 'ready' }
  if (item.summarized) return { item, status: 'ready' }
  return { item, status: failed === item.id ? 'failed' : 'loading' }
}
