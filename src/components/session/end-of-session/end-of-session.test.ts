import { describe, expect, it } from 'vitest'

import type { ItemView } from '@/lib/item-view'
import { sessionTopics } from './end-of-session'

const item = (id: string, category: ItemView['category'], action: ItemView['action']) => ({ id, category, action }) as ItemView

describe('sessionTopics', () => {
  it('lists the categories of the handled items, the most frequent first', () => {
    expect(sessionTopics([item('a', 'data', 'saved'), item('b', 'ia', 'skipped'), item('c', 'ia', 'read_full'), item('d', 'front', null)])).toEqual([
      'ia',
      'data',
    ])
  })

  it('falls back to every item when none was handled', () => {
    expect(sessionTopics([item('a', 'secu', null), item('b', null, null)])).toEqual(['secu'])
  })
})
