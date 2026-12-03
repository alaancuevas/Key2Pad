import { useState, useEffect, type ReactNode } from 'react'
import { IconBug, IconCoffee, IconExternalLink, IconHeart, IconStar } from '../components/icons'
import { useI18n } from '../i18n/I18nProvider'

// Every link is https on github.com or ko-fi.com, the only hosts the main process opens (external-links.ts).
const LINKS = {
  sponsors: 'https://github.com/sponsors/alaancuevas',
  kofi: 'https://ko-fi.com/aroycuevas',
  repo: 'https://github.com/alaancuevas/Key2Pad'
}

/** The two ways to donate first, then the free ways to help. Legal lives in Settings. */
export function SupportPage(): JSX.Element {
  const { t } = useI18n()
  const [version, setVersion] = useState<string>('')

  useEffect(() => {
    window.key2pad.getAppVersion().then(setVersion).catch(() => {})
  }, [])

  const open = (url: string): void => {
    window.open(url, '_blank')
  }

  const reportBug = (): void => {
    const title = encodeURIComponent(`[Bug v${version || '?'}] `)
    open(`${LINKS.repo}/issues/new?title=${title}&body=${encodeURIComponent(buildReportBody(version))}`)
  }

  return (
    <div className="settings-page">
      <header className="settings-page-header">
        <h2 className="settings-page-title">{t('support.title')}</h2>
        <p className="settings-page-subtitle">{t('support.subtitle')}</p>
      </header>

      <div className="support-choices">
        <SupportChoice
          primary
          icon={<IconHeart size={20} />}
          title={t('support.sponsors')}
          desc={t('support.sponsors.desc')}
          action={t('support.sponsors.open')}
          onOpen={() => open(LINKS.sponsors)}
        />
        <SupportChoice
          icon={<IconCoffee size={20} />}
          title={t('support.kofi')}
          desc={t('support.kofi.desc')}
          action={t('support.kofi.open')}
          onOpen={() => open(LINKS.kofi)}
        />
      </div>

      <section className="settings-card">
        <header className="settings-card-header">
          <span className="settings-card-icon">
            <IconStar size={16} />
          </span>
          <h3 className="settings-card-title">{t('support.free')}</h3>
        </header>
        <div className="settings-card-body">
          <div className="settings-actions-grid">
            <button type="button" className="settings-action-card" onClick={() => open(LINKS.repo)}>
              <IconStar size={20} />
              <div className="settings-action-card-text">
                <div className="settings-action-card-title">{t('support.star')}</div>
                <div className="settings-action-card-desc">{t('support.star.desc')}</div>
              </div>
              <IconExternalLink size={14} className="settings-action-card-link" />
            </button>
            <button type="button" className="settings-action-card" onClick={reportBug}>
              <IconBug size={20} />
              <div className="settings-action-card-text">
                <div className="settings-action-card-title">{t('support.report')}</div>
                <div className="settings-action-card-desc">{t('support.report.desc')}</div>
              </div>
              <IconExternalLink size={14} className="settings-action-card-link" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

function SupportChoice({
  primary = false,
  icon,
  title,
  desc,
  action,
  onOpen
}: {
  primary?: boolean
  icon: ReactNode
  title: string
  desc: string
  action: string
  onOpen: () => void
}): JSX.Element {
  return (
    <section className={primary ? 'support-choice is-primary' : 'support-choice'}>
      <div className="support-choice-head">
        <span className="support-choice-icon">{icon}</span>
        <div>
          <h3 className="support-choice-title">{title}</h3>
          <p className="support-choice-desc">{desc}</p>
        </div>
      </div>
      <button type="button" className={primary ? 'btn btn-primary' : 'btn btn-secondary'} onClick={onOpen}>
        <IconExternalLink size={16} />
        {action}
      </button>
    </section>
  )
}

/** Version and platform only; the issue form shows them before anything is sent. */
function buildReportBody(version: string): string {
  return [
    '<!-- Describe the bug, steps to reproduce, and expected behavior -->',
    '',
    '',
    '---',
    `Key2Pad: v${version || 'unknown'}`,
    `OS: ${navigator.platform}`
  ].join('\n')
}
