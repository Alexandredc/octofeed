import { useRouter } from '@tanstack/react-router'
import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n/i18n-provider'
import { setUiPreferences } from '@/i18n/preferences.functions'

function isDarkNow(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
}

/** Switches between light and dark; the choice is kept in a cookie (Réglages › Général offers "system" too). */
export function ThemeToggle() {
  const { t } = useI18n()
  const router = useRouter()
  const [dark, setDark] = useState(false)

  // The class is set before paint (cookie or system preference); read it once mounted.
  useEffect(() => setDark(isDarkNow()), [])

  async function toggle() {
    const next = isDarkNow() ? 'light' : 'dark'
    const root = document.documentElement
    root.classList.toggle('dark', next === 'dark')
    root.dataset.theme = next
    setDark(next === 'dark')
    await setUiPreferences({ data: { theme: next } })
    await router.invalidate()
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? t('app.toLight') : t('app.toDark')}
      onClick={() => void toggle()}
      className="size-9 shrink-0 text-muted-foreground"
    >
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  )
}
