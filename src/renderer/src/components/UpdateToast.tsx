import { useState, useEffect } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { useUpdate } from '../app/UpdateProvider'

export function UpdateToast(): JSX.Element | null {
  const { t } = useI18n()
  const { state } = useUpdate()
  const [dismissed, setDismissed] = useState(false)
  const [showDetails, setShowDetails] = useState(false)

  useEffect(() => {
    if (state?.phase === 'available' || state?.phase === 'downloaded') {
      setDismissed(false)
    }
  }, [state?.phase])

  if (!state) return null
  if (dismissed) return null
  const { phase, newVersion, downloadProgress, error } = state

  const visible =
    phase === 'available' ||
    phase === 'downloading' ||
    phase === 'downloaded' ||
    phase === 'error'
  if (!visible) return null

  return (
    <div className="update-toast">
      <div className="update-toast-body">
        {phase === 'available' && (
          <>
            <strong>{t('update.toast.available.title')}: v{newVersion}</strong>
            <span>{t('update.toast.available.desc')}</span>
          </>
        )}
        {phase === 'downloading' && (
          <>
            <strong>{t('update.toast.downloading')} v{newVersion}…</strong>
            <div className="update-toast-progress">
              <div
                className="update-toast-progress-bar"
                style={{ width: `${downloadProgress ?? 0}%` }}
              />
            </div>
            <span>{downloadProgress ?? 0}%</span>
          </>
        )}
        {phase === 'downloaded' && (
          <>
            <strong>v{newVersion} {t('update.toast.downloaded.title')}</strong>
            <span>{t('update.toast.downloaded.desc')}</span>
          </>
        )}
        {phase === 'error' && (
          <>
            <strong>{t('update.toast.error.title')}</strong>
            <span>{t('update.toast.error.desc')}</span>
            <button
              className="update-toast-btn-link"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--primary)',
                cursor: 'pointer',
                fontSize: '11px',
                padding: 0,
                textAlign: 'left',
                marginTop: '4px',
                textDecoration: 'underline'
              }}
              onClick={() => setShowDetails(!showDetails)}
            >
              {showDetails ? t('update.toast.hideDetails') : t('update.toast.showDetails')}
            </button>
            {showDetails && (
              <pre
                style={{
                  maxHeight: '80px',
                  overflowY: 'auto',
                  fontSize: '9px',
                  fontFamily: 'monospace',
                  background: 'rgba(0,0,0,0.3)',
                  padding: '6px',
                  borderRadius: '4px',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                  marginTop: '6px',
                  color: '#ff8a80'
                }}
              >
                {error ? error.slice(0, 500) : 'Unknown error'}
              </pre>
            )}
          </>
        )}
      </div>
      <div className="update-toast-actions">
        {phase === 'available' && (
          <button className="update-toast-btn-primary" onClick={() => window.key2pad.downloadUpdate()}>
            {t('settings.updates.download')}
          </button>
        )}
        {phase === 'downloaded' && (
          <button className="update-toast-btn-primary" onClick={() => window.key2pad.installUpdate()}>
            {t('settings.updates.install')}
          </button>
        )}
        <button className="update-toast-btn-secondary" onClick={() => setDismissed(true)}>
          {t('update.toast.later')}
        </button>
      </div>
    </div>
  )
}
