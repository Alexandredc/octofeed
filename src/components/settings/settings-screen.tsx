import { Link } from '@tanstack/react-router'

import type { Theme } from '@/i18n/preferences.functions'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import type { SettingsData } from '@/server/settings.functions'
import { AiSection } from './ai-section'
import { GeneralSection } from './general-section'
import { AccessSection } from './access-section'
import { AboutSection, BriefSection, DataSection } from './other-sections'
import { ScoreSection } from './score-section'
import { SourcesSection } from './sources-section'
import { useProfile } from './use-profile'

export const SETTINGS_SECTIONS = ['general', 'sources', 'ai', 'score', 'brief', 'data', 'about'] as const
export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]

export function SettingsScreen({ data, section, theme }: { data: SettingsData; section: SettingsSectionId; theme: Theme }) {
  const { t } = useI18n()
  const { profile, save, state } = useProfile(data.profile)

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-8">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-[-0.025em]">{t('settings.title')}</h1>
        <p role="status" className="text-xs text-muted-foreground">
          {state === 'saved' && t('settingsUi.saved')}
          {state === 'error' && <span className="text-[#B91C1C] dark:text-red-400">{t('settingsUi.saveError')}</span>}
        </p>
      </div>
      {data.demo && <p className="mt-2 text-[13px] text-muted-foreground">{t('settingsUi.demoNotice')}</p>}

      <div className="mt-6 grid gap-6 md:grid-cols-[220px_1fr]">
        <nav aria-label={t('settingsUi.nav')} className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <ul className="flex gap-1 md:flex-col">
            {SETTINGS_SECTIONS.map((id) => (
              <li key={id}>
                <Link
                  to="/settings"
                  search={{ section: id }}
                  aria-current={id === section ? 'page' : undefined}
                  className={cn(
                    'flex h-11 items-center rounded-lg px-3 text-sm whitespace-nowrap md:h-9',
                    id === section ? 'bg-brand-soft font-semibold text-brand-soft-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {t(`settings.sections.${id}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          {section === 'general' && <GeneralSection profile={profile} save={save} theme={theme} />}
          {section === 'sources' && (
            <SourcesSection
              sources={data.sources}
              profile={profile}
              save={save}
            />
          )}
          {section === 'ai' && <AiSection profile={profile} save={save} detected={data.detected} apiKeys={data.apiKeys} voiceKeys={data.voiceKeys} />}
          {section === 'score' && <ScoreSection profile={profile} save={save} />}
          {section === 'brief' && <BriefSection profile={profile} save={save} voiceKeys={data.voiceKeys} />}
          {section === 'data' && (
            <div className="space-y-5">
              <DataSection profile={profile} save={save} databaseUrl={data.databaseUrl} />
              {data.signInEnabled && <AccessSection />}
            </div>
          )}
          {section === 'about' && <AboutSection />}
        </div>
      </div>
    </main>
  )
}
