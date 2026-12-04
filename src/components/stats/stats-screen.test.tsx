import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { StatsView } from '@/server/stats.server'
import { renderInApp } from '@/test/render'
import { StatsScreen } from './stats-screen'

const stats: StatsView = {
  days: 7,
  kpis: { sessionsCompleted: 5, streak: 4, averageMinutes: 28, chosenMinutes: 30, itemsPerSession: 5.5, jevTop3Share: 64 },
  minutesPerDay: Array.from({ length: 7 }, (_, index) => ({ date: `2026-11-2${index + 3}`, minutes: index % 2 ? 25 : null })),
  actions: { summary_enough: 10, read_full: 5, saved: 2, skipped: 3 },
  heatmap: Array.from({ length: 7 }, () => Array.from({ length: 24 }, (_, hour) => (hour === 7 ? 3 : 0))),
  minutesByCategory: [{ category: 'data', minutes: 42 }],
  sources: [{ name: 'Lobsters', received: 10, handled: 8, fullReadShare: 12, averageScore: 40 }],
  insights: [
    { kind: 'skipped', sourceName: 'Lobsters', share: 72 },
    { kind: 'overflow', weekday: 1, minutes: 9 },
  ],
}

describe('StatsScreen', () => {
  it('shows the key figures, the breakdowns and the insights', async () => {
    renderInApp(<StatsScreen stats={stats} />, { path: '/stats' })
    expect(await screen.findByText('5 / 7 j')).toBeInTheDocument()
    expect(screen.getByText('4 jours d’affilée en cours')).toBeInTheDocument()
    expect(screen.getByText('64 %')).toBeInTheDocument()
    expect(screen.getByText('5,5')).toBeInTheDocument()
    expect(screen.getByText('50 %')).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Lobsters' })).toBeInTheDocument()
    expect(screen.getByText('Lobsters te prend du temps pour peu de valeur')).toBeInTheDocument()
    expect(screen.getByText('Tes sessions débordent le lundi')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Nombre d’actions par heure et par jour' })).toBeInTheDocument()
  })

  it('labels each day with a session with its minutes, and only the busiest day over 90 days', async () => {
    const { unmount } = renderInApp(<StatsScreen stats={stats} />, { path: '/stats' })
    await screen.findByText('5 / 7 j')
    expect(screen.getAllByTestId('minutes-label').map((label) => label.textContent)).toEqual(['25', '25', '25'])
    unmount()

    const minutesPerDay = Array.from({ length: 90 }, (_, index) => ({ date: new Date(Date.UTC(2026, 8, 1 + index)).toISOString().slice(0, 10), minutes: index % 3 ? 10 + index : null }))
    renderInApp(<StatsScreen stats={{ ...stats, days: 90, minutesPerDay }} />, { path: '/stats' })
    await screen.findByText('5 / 90 j')
    expect(screen.getAllByTestId('minutes-label').map((label) => label.textContent)).toEqual(['99'])
  })

  it('shows the day, its minutes and a value under the cursor', async () => {
    renderInApp(<StatsScreen stats={stats} />, { path: '/stats' })
    const bars = await screen.findAllByTestId('minutes-bar')
    await userEvent.hover(bars[1]!)
    const tooltip = screen.getByTestId('minutes-tooltip')
    expect(tooltip).toHaveTextContent('25 min')
    expect(tooltip).toHaveTextContent('mardi 24 novembre')
    expect(screen.queryByRole('radiogroup', { name: 'Regrouper par' })).not.toBeInTheDocument()
  })

  it('groups 90 days by month with the average per day with a session', async () => {
    const minutesPerDay = Array.from({ length: 90 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 8, 1 + index)).toISOString().slice(0, 10),
      minutes: index < 30 ? (index % 2 ? 20 : null) : 40,
    }))
    renderInApp(<StatsScreen stats={{ ...stats, days: 90, minutesPerDay }} />, { path: '/stats' })
    await userEvent.click(await screen.findByRole('radio', { name: 'Mois' }))
    expect(screen.getByRole('heading', { name: 'Minutes de veille par mois' })).toBeInTheDocument()
    expect(screen.getAllByTestId('minutes-bar')).toHaveLength(3)

    const chart = screen.getByRole('group', { name: /Minutes de veille sur 90 jours/ })
    chart.focus()
    await userEvent.keyboard('{Home}')
    const tooltip = screen.getByTestId('minutes-tooltip')
    expect(tooltip).toHaveTextContent('20 min en moyenne')
    expect(tooltip).toHaveTextContent('septembre 2026')
    expect(tooltip).toHaveTextContent('300 min au total · 15 jours avec session sur 30')
  })

  it('explains when there is no session yet', async () => {
    renderInApp(<StatsScreen stats={{ ...stats, kpis: { ...stats.kpis, sessionsCompleted: 0 }, insights: [] }} />, { path: '/stats' })
    expect(await screen.findByText('Pas encore de session terminée sur cette période.')).toBeInTheDocument()
  })
})
