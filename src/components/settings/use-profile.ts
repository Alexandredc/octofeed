import { useRef, useState } from 'react'

import type { ProfileRow } from '@/db/schema'
import { saveProfile } from '@/server/settings.functions'

export type ProfileUpdate = Parameters<typeof saveProfile>[0]['data']
export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Local copy of the profile; each change is saved right away. */
export function useProfile(initial: ProfileRow) {
  const [profile, setProfile] = useState(initial)
  const [state, setState] = useState<SaveState>('idle')
  const pending = useRef(0)

  async function save(patch: ProfileUpdate) {
    setProfile((current) => ({ ...current, ...patch }) as ProfileRow)
    pending.current += 1
    setState('saving')
    try {
      await saveProfile({ data: patch })
      setState(pending.current === 1 ? 'saved' : 'saving')
    } catch (error) {
      console.error('Could not save the profile', error)
      setState('error')
    } finally {
      pending.current -= 1
    }
  }

  return { profile, save, state }
}
