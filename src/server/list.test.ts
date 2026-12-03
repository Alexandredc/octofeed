import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../db/client.ts'
import { seedDemo } from '../db/demo/seed-demo.ts'
import { createTestDb } from '../test/db.ts'
import { loadList } from './list.server.ts'
import { rulesRanker } from './ranking/rules-ranker.ts'
import { getOrCreateSession, recordAction, setSaved } from './session.server.ts'

const NOW = new Date('2026-12-01T07:00:00')
let db: Db

beforeEach(async () => {
  db = await createTestDb()
  await seedDemo(db, NOW, { history: false })
})

describe('loadList', () => {
  it('lists every item, highest weighted score first, when there is no session', async () => {
    const list = await loadList(db, { uiLocale: 'fr', now: NOW })
    expect(list.items).toHaveLength(12)
    expect(list.sessionItemIds).toEqual([])
    expect(list.items[0]?.id).toBe('a1')
    expect(list.items.at(-1)?.id).toBe('a12')
  })

  it('only goes back a week', async () => {
    const inEightDays = new Date(NOW.getTime() + 8 * 24 * 3600_000)
    expect((await loadList(db, { uiLocale: 'fr', now: inEightDays })).items).toHaveLength(0)
  })

  it('keeps saved items past the week, apart from whether they were read', async () => {
    await setSaved(db, 'a3', true, NOW)
    await recordAction(db, { itemId: 'a3', action: 'read_full' }, NOW)
    await recordAction(db, { itemId: 'a4', action: 'saved' }, NOW)
    const inEightDays = new Date(NOW.getTime() + 8 * 24 * 3600_000)
    const list = await loadList(db, { uiLocale: 'fr', now: inEightDays })
    expect(list.items.map((item) => [item.id, item.action, item.savedAt !== null])).toEqual(
      expect.arrayContaining([
        ['a3', 'read_full', true],
        ['a4', 'saved', true],
      ]),
    )
    expect(list.items).toHaveLength(2)

    await setSaved(db, 'a3', false, NOW)
    expect((await loadList(db, { uiLocale: 'fr', now: inEightDays })).items.map((item) => item.id)).toEqual(['a4'])
  })

  it('puts today’s session first, in its order', async () => {
    const session = await getOrCreateSession(db, {
      minutes: 15,
      uiLocale: 'fr',
      now: NOW,
      demo: false,
      rankerFor: () => rulesRanker,
    })
    const list = await loadList(db, { uiLocale: 'fr', now: NOW })
    const sessionIds = session.items.map((item) => item.id)
    expect(list.items.slice(0, sessionIds.length).map((item) => item.id)).toEqual(sessionIds)
    expect(list.sessionItemIds).toEqual(sessionIds)
  })
})
