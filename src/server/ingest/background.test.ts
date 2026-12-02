import { describe, expect, it, vi } from 'vitest'

import { runMorningBrief } from './background.server.ts'

describe('runMorningBrief', () => {
  it('syncs, then composes the session, then prepares the matinal', async () => {
    const order: string[] = []
    await runMorningBrief({
      sync: async () => order.push('sync'),
      composeSession: async () => void order.push('session'),
      prepareMatinal: async () => void order.push('matinal'),
    })
    expect(order).toEqual(['sync', 'session', 'matinal'])
  })

  it('goes on when a step fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const prepareMatinal = vi.fn(async () => {})
    await runMorningBrief({
      sync: async () => Promise.reject(new Error('offline')),
      composeSession: async () => Promise.reject(new Error('ranker down')),
      prepareMatinal,
    })
    expect(prepareMatinal).toHaveBeenCalled()
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })
})
