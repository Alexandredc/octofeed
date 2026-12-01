import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { I18nProvider, useI18n } from './i18n-provider'

function Label() {
  const { t, locale } = useI18n()
  return (
    <p>
      {locale}:{t('nav.settings')}
    </p>
  )
}

afterEach(() => {
  document.documentElement.lang = ''
})

describe('useI18n', () => {
  it('uses the provider locale', () => {
    render(
      <I18nProvider locale="en">
        <Label />
      </I18nProvider>,
    )
    expect(screen.getByText('en:Settings')).toBeInTheDocument()
  })

  it('falls back to the page language instead of throwing outside the provider', () => {
    document.documentElement.lang = 'en'
    render(<Label />)
    expect(screen.getByText('en:Settings')).toBeInTheDocument()
  })

  it('falls back to French when the page language is unknown', () => {
    render(<Label />)
    expect(screen.getByText('fr:Réglages')).toBeInTheDocument()
  })
})
