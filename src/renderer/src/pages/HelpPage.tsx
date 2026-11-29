import { useState, useEffect, type ReactNode } from 'react'
import { LegalModal, type LegalDoc } from '../components/LegalModal'
import {
  IconBug,
  IconScale,
  IconFileText,
  IconGithub,
  IconExternalLink
} from '../components/icons'
import { useI18n } from '../i18n/I18nProvider'

export function HelpPage(): JSX.Element {
  const { t } = useI18n()
  const [version, setVersion] = useState<string>('')
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(null)

  useEffect(() => {
    window.key2pad.getAppVersion().then(setVersion).catch(() => {})
  }, [])

  const handleReportGithub = (): void => {
    window.open(
      `https://github.com/alaancuevas/Key2Pad/issues/new?title=${encodeURIComponent(`[Bug v${version || '?'}] `)}&body=${encodeURIComponent(buildReportBody(version))}`,
      '_blank'
    )
  }

  return (
    <div className="settings-page">
      <header className="settings-page-header">
        <h2 className="settings-page-title">{t('help.title')}</h2>
        <p className="settings-page-subtitle">{t('help.subtitle')}</p>
      </header>

      <HelpCard icon={<IconBug size={16} />} title={t('help.support')}>
        <div className="settings-actions-grid">
          <button className="settings-action-card" onClick={handleReportGithub}>
            <IconGithub size={20} />
            <div className="settings-action-card-text">
              <div className="settings-action-card-title">{t('help.support.github')}</div>
              <div className="settings-action-card-desc">{t('help.support.github.desc')}</div>
            </div>
            <IconExternalLink size={14} className="settings-action-card-link" />
          </button>
        </div>
      </HelpCard>

      <HelpCard icon={<IconScale size={16} />} title={t('help.legal')}>
        <div className="settings-actions-grid">
          <button className="settings-action-card" onClick={() => setLegalDoc('terms')}>
            <IconFileText size={20} />
            <div className="settings-action-card-text">
              <div className="settings-action-card-title">{t('help.legal.terms')}</div>
              <div className="settings-action-card-desc">{t('help.legal.terms.desc')}</div>
            </div>
          </button>
          <button className="settings-action-card" onClick={() => setLegalDoc('privacy')}>
            <IconFileText size={20} />
            <div className="settings-action-card-text">
              <div className="settings-action-card-title">{t('help.legal.privacy')}</div>
              <div className="settings-action-card-desc">{t('help.legal.privacy.desc')}</div>
            </div>
          </button>
        </div>
      </HelpCard>

      {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}
    </div>
  )
}

function HelpCard({
  icon,
  title,
  children
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}): JSX.Element {
  return (
    <section className="settings-card">
      <header className="settings-card-header">
        <span className="settings-card-icon">{icon}</span>
        <h3 className="settings-card-title">{title}</h3>
      </header>
      <div className="settings-card-body">{children}</div>
    </section>
  )
}

function buildReportBody(version: string): string {
  return [
    '<!-- Describe the bug, steps to reproduce, and expected behavior -->',
    '',
    '',
    '---',
    `Key2Pad: v${version || 'unknown'}`,
    `OS: ${navigator.platform}`,
    `User-Agent: ${navigator.userAgent}`
  ].join('\n')
}
