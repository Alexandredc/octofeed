import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { getReadyDb } from './db.server.ts'
import { computeStats } from './stats.server.ts'

export const getStats = createServerFn({ method: 'GET' })
  .validator(z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]) }))
  .handler(async ({ data }) => computeStats(await getReadyDb(), { days: data.days, now: new Date() }))
