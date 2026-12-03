import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderInApp } from '@/test/render'
import { AboutSection } from './other-sections'

describe('AboutSection', () => {
  it('links the MIT license and the source code', async () => {
    renderInApp(<AboutSection />, { path: '/settings' })
    expect(await screen.findByRole('link', { name: 'MIT' })).toHaveAttribute('href', 'https://github.com/Alexandredc/octofeed/blob/main/LICENSE')
    expect(screen.getByRole('link', { name: 'github.com/Alexandredc/octofeed' })).toHaveAttribute('href', 'https://github.com/Alexandredc/octofeed')
  })
})
