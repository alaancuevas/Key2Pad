import type { PipelineStatus } from '@shared/types'
import type { ComponentType } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import type { TranslationKey } from '../i18n/translations'
import { IconHome, IconGrid, IconSettings, IconHelpCircle } from './icons'

export type Page = 'home' | 'profiles' | 'settings' | 'help'

interface SidebarProps {
  currentPage: Page
  onNavigate: (page: Page) => void
  pipelineStatus: PipelineStatus
}

const NAV_ITEMS: { id: Page; Icon: ComponentType<{ size?: number }>; labelKey: TranslationKey }[] = [
  { id: 'home', Icon: IconHome, labelKey: 'sidebar.home' },
  { id: 'profiles', Icon: IconGrid, labelKey: 'sidebar.profiles' },
  { id: 'settings', Icon: IconSettings, labelKey: 'sidebar.settings' },
  { id: 'help', Icon: IconHelpCircle, labelKey: 'sidebar.help' }
]

const STATUS_COLORS: Record<PipelineStatus, string> = {
  running: 'var(--success)',
  paused: 'var(--warning)',
  stopped: 'var(--text-muted)',
  error: 'var(--error)'
}

const STATUS_LABEL: Record<PipelineStatus, string> = {
  running: 'Running',
  paused: 'Paused',
  stopped: 'Stopped',
  error: 'Error'
}

export function Sidebar({ currentPage, onNavigate, pipelineStatus }: SidebarProps): JSX.Element {
  const { t } = useI18n()
  return (
    <nav className="sidebar">
      <div className="sidebar-brand" aria-hidden="true">
        <div className="sidebar-brand-mark">K2</div>
      </div>

      <div className="sidebar-nav">
        {NAV_ITEMS.map(({ id, Icon, labelKey }) => {
          const active = currentPage === id
          return (
            <button
              key={id}
              type="button"
              className={`sidebar-item ${active ? 'active' : ''}`}
              onClick={() => onNavigate(id)}
              aria-label={t(labelKey)}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={20} />
              <span className="sidebar-tooltip">{t(labelKey)}</span>
            </button>
          )
        })}
      </div>

      <div className="sidebar-spacer" />

      <div
        className={`sidebar-status sidebar-status-${pipelineStatus}`}
        title={`Pipeline: ${STATUS_LABEL[pipelineStatus]}`}
      >
        <span
          className="sidebar-status-dot"
          style={{ background: STATUS_COLORS[pipelineStatus] }}
        />
      </div>
    </nav>
  )
}
