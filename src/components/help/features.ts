import { BarChart3, Headphones, Keyboard, Layers, List, Settings, Sparkles, Terminal } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface Feature {
  id: 'session' | 'matinal' | 'list' | 'stats' | 'discovery' | 'settings' | 'shortcuts' | 'cli'
  Icon: LucideIcon
  to?: '/session' | '/list' | '/stats' | '/settings'
  section?: 'sources'
  /** The `data-tour` name of the element the tour highlights; the tour centers the step without one. */
  target?: string
}

export const CLI_COMMANDS = ['start', 'stop', 'status', 'logs'] as const
export const SHORTCUTS = [
  { keys: ['←', '→'], id: 'move' },
  { keys: ['e'], id: 'summary' },
  { keys: ['s'], id: 'save' },
  { keys: ['o'], id: 'open' },
] as const

/** Every feature the help and the welcome tour describe, in the order they are presented. */
export const FEATURES: readonly Feature[] = [
  { id: 'session', Icon: Layers, to: '/session', target: 'session' },
  { id: 'matinal', Icon: Headphones, target: 'matinal' },
  { id: 'list', Icon: List, to: '/list', target: 'list' },
  { id: 'stats', Icon: BarChart3, to: '/stats', target: 'stats' },
  { id: 'discovery', Icon: Sparkles, to: '/settings', section: 'sources', target: 'settings' },
  { id: 'settings', Icon: Settings, to: '/settings', target: 'settings' },
  { id: 'shortcuts', Icon: Keyboard },
  { id: 'cli', Icon: Terminal },
]
