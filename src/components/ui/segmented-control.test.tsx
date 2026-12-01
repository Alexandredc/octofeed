import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SegmentedControl } from './segmented-control'

const options = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '60 min' },
] as const

describe('SegmentedControl', () => {
  it('checks only the current value', () => {
    render(
      <SegmentedControl
        aria-label="Session length"
        options={options}
        value={30}
        onValueChange={() => {}}
      />,
    )
    expect(screen.getByRole('radiogroup', { name: 'Session length' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '30 min' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '15 min' })).not.toBeChecked()
  })

  it('reports the picked value with its original type', async () => {
    const onValueChange = vi.fn()
    render(
      <SegmentedControl
        aria-label="Session length"
        options={options}
        value={30}
        onValueChange={onValueChange}
      />,
    )
    await userEvent.click(screen.getByRole('radio', { name: '60 min' }))
    expect(onValueChange).toHaveBeenCalledWith(60)
  })

  it('keeps the current value when the selected item is clicked again', async () => {
    const onValueChange = vi.fn()
    render(
      <SegmentedControl
        aria-label="Session length"
        options={options}
        value={30}
        onValueChange={onValueChange}
      />,
    )
    await userEvent.click(screen.getByRole('radio', { name: '30 min' }))
    expect(onValueChange).not.toHaveBeenCalled()
  })
})
