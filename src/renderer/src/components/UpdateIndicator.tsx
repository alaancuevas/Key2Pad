import { useState, useEffect, useRef } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { useUpdate } from '../app/UpdateProvider'
import type { TranslationKey } from '../i18n/translations'

export function UpdateIndicator(): JSX.Element {
  const { t } = useI18n()
  const { state: update, version } = useUpdate()
  const [open, setOpen] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const popRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent): void => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const phase = update?.phase ?? 'idle'
  const dotClass =
    phase === 'available' || phase === 'downloaded' ? 'update-indicator-dot has-update'
    : phase === 'downloading' || phase === 'checking' ? 'update-indicator-dot is-checking'
    : phase === 'error' ? 'update-indicator-dot has-error'
    : 'update-indicator-dot'

  const handleCheck = async (): Promise<void> => {
    await window.key2pad.checkForUpdates()
  }

  const lastCheck = update?.lastCheckAt
    ? new Date(update.lastCheckAt).toLocaleString()
    : t('settings.updates.never')

  return (
    <div className="update-indicator" ref={popRef}>
      <button
        className="update-indicator-btn"
        onClick={() => setOpen((v) => !v)}
        title={t('settings.updates.status')}
      >
        <span className={dotClass} />
        <span className="update-indicator-version">v{version || '-'}</span>
      </button>

      {open && (
        <div className="update-indicator-pop">
          <div className="update-indicator-pop-row">
            <span className="update-indicator-pop-label">{t('settings.about.version')}</span>
            <span className="update-indicator-pop-value">v{version}</span>
          </div>
          <div className="update-indicator-pop-row">
            <span className="update-indicator-pop-label">{t('settings.updates.status')}</span>
            <span className="update-indicator-pop-value">{t(phaseKey(phase))}</span>
          </div>
          {update?.newVersion && phase !== 'not-available' && (
            <div className="update-indicator-pop-row">
              <span className="update-indicator-pop-label">{t('settings.updates.newVersion')}</span>
              <span className="update-indicator-pop-value">v{update.newVersion}</span>
            </div>
          )}
          {phase === 'downloading' && (
            <div className="update-indicator-pop-row">
              <span className="update-indicator-pop-label">{t('settings.updates.progress')}</span>
              <span className="update-indicator-pop-value">{update?.downloadProgress ?? 0}%</span>
            </div>
          )}
          {phase === 'error' && update?.error && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '4px 8px' }}>
              <div className="update-indicator-pop-error" style={{ margin: 0 }}>
                {t('update.toast.error.desc')}
              </div>
              <button
                className="update-toast-btn-link"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  cursor: 'pointer',
                  fontSize: '10px',
                  padding: 0,
                  textAlign: 'left',
                  textDecoration: 'underline'
                }}
                onClick={() => setShowDetails(!showDetails)}
              >
                {showDetails ? t('update.toast.hideDetails') : t('update.toast.showDetails')}
              </button>
              {showDetails && (
                <pre
                  style={{
                    maxHeight: '60px',
                    maxWidth: '240px',
                    overflowY: 'auto',
                    fontSize: '9px',
                    fontFamily: 'monospace',
                    background: 'rgba(0,0,0,0.3)',
                    padding: '4px',
                    borderRadius: '4px',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    color: '#ff8a80',
                    margin: 0
                  }}
                >
                  {update.error.slice(0, 500)}
                </pre>
              )}
            </div>
          )}
          <div className="update-indicator-pop-row">
            <span className="update-indicator-pop-label">{t('settings.updates.lastCheck')}</span>
            <span className="update-indicator-pop-value">{lastCheck}</span>
          </div>

          <div className="update-indicator-pop-actions">
            {phase === 'available' && (
              <button className="update-indicator-pop-primary" onClick={() => window.key2pad.downloadUpdate()}>
                {t('settings.updates.download')}
              </button>
            )}
            {phase === 'downloaded' && (
              <button className="update-indicator-pop-primary" onClick={() => window.key2pad.installUpdate()}>
                {t('settings.updates.install')}
              </button>
            )}
            {(phase === 'idle' || phase === 'not-available' || phase === 'error') && (
              <button className="update-indicator-pop-primary" onClick={handleCheck}>
                {t('settings.updates.check')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function phaseKey(p: string): TranslationKey {
  switch (p) {
    case 'checking': return 'update.phase.checking'
    case 'available': return 'update.phase.available'
    case 'not-available': return 'update.phase.notAvailable'
    case 'downloading': return 'update.phase.downloading'
    case 'downloaded': return 'update.phase.downloaded'
    case 'error': return 'update.phase.error'
    default: return 'update.phase.idle'
  }
}
