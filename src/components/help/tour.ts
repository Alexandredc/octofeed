import type { useI18n } from '@/i18n/i18n-provider'
import { CLI_COMMANDS, FEATURES, SHORTCUTS } from './features'

type Translate = ReturnType<typeof useI18n>['t']

export const TOUR_SEEN_KEY = 'octofeed.tour.v1'

export function tourSeen(): boolean {
  try {
    return window.localStorage.getItem(TOUR_SEEN_KEY) !== null
  } catch {
    return true
  }
}

function markTourSeen() {
  try {
    window.localStorage.setItem(TOUR_SEEN_KEY, new Date().toISOString())
  } catch {
    // Private windows can refuse storage: the tour then shows again next time.
  }
}

/** The header link and the phone tab share a target name: the one on screen wins. */
function visibleTarget(name: string): Element | undefined {
  return Array.from(document.querySelectorAll(`[data-tour="${name}"]`)).find((element) => element.getClientRects().length > 0)
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function terminalHtml(t: Translate): string {
  const lines = CLI_COMMANDS.map(
    (command) =>
      `<div class="terminal-line"><span class="terminal-prompt" aria-hidden="true">$</span><code>octofeed ${command}</code><span class="terminal-note"># ${escape(t(`help.cli.${command}`))}</span></div>`,
  )
  return `<div class="terminal">${lines.join('')}</div>`
}

function shortcutsHtml(t: Translate): string {
  const rows = SHORTCUTS.map(
    (shortcut) =>
      `<li><span>${shortcut.keys.map((key) => `<kbd>${escape(key)}</kbd>`).join(' ')}</span>${escape(t(`help.shortcuts.${shortcut.id}`))}</li>`,
  )
  return `<ul class="shortcut-list">${rows.join('')}</ul>`
}

/** Walks through the features, highlighting each one where it lives on the page. */
export async function startTour(t: Translate) {
  const { driver } = await import('driver.js')
  const steps = [
    { title: t('help.welcomeTitle'), text: t('help.welcomeText') },
    ...FEATURES.map((feature) => ({
      target: feature.target,
      title: t(`help.features.${feature.id}.title`),
      text: t(`help.features.${feature.id}.text`),
      html: feature.id === 'cli' ? terminalHtml(t) : feature.id === 'shortcuts' ? shortcutsHtml(t) : '',
    })),
    { target: 'help', title: t('help.endTitle'), text: t('help.findAgain') },
  ]
  const tour = driver({
    showProgress: true,
    progressText: t('help.step', { current: '{{current}}', total: '{{total}}' }),
    nextBtnText: t('help.next'),
    prevBtnText: t('help.previous'),
    doneBtnText: t('help.done'),
    closeBtnLabel: t('help.close'),
    popoverClass: 'octofeed-tour',
    overlayOpacity: 0.45,
    stagePadding: 6,
    stageRadius: 10,
    smoothScroll: true,
    steps: steps.map((step) => {
      const element = step.target ? visibleTarget(step.target) : undefined
      return {
        ...(element ? { element } : {}),
        popover: { title: escape(step.title), description: `<p>${escape(step.text)}</p>${'html' in step ? step.html : ''}`, side: 'bottom' as const, align: 'center' as const },
      }
    }),
    onDestroyed: markTourSeen,
  })
  tour.drive()
  return tour
}
