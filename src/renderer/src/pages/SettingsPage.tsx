import { useState, useEffect, type ReactNode } from 'react'
import {
  IconSettings,
  IconMonitor,
  IconBell,
  IconInfo,
  IconKeyboard,
  IconRefresh
} from '../components/icons'
import type { KeyboardDevice } from '@shared/types'
import { useI18n } from '../i18n/I18nProvider'
import { LANGUAGES } from '../i18n/translations'
import { useUpdate } from '../app/UpdateProvider'
import { Switch } from '../components/Switch'

interface SettingsPageProps {
  overlayVisible: boolean
  onToggleOverlay: () => void
}

export function SettingsPage({ overlayVisible, onToggleOverlay }: SettingsPageProps): JSX.Element {
  const { t, lang, setLang } = useI18n()
  const { state: update, version } = useUpdate()
  const [autoUpdate, setAutoUpdate] = useState<boolean>(true)
  const [overlayMode, setOverlayModeState] = useState<'pill' | 'gamepad'>('pill')
  const [keyboards, setKeyboards] = useState<KeyboardDevice[]>([])
  const [showUpdateDetails, setShowUpdateDetails] = useState(false)
  const [isLanModeEnabled, setIsLanModeEnabled] = useState<boolean>(false)
  const [lanSelected, setLanSelected] = useState<{ path: string; name: string } | null>(null)

  const SHOW_LAN_COOP = false

  useEffect(() => {
    window.key2pad.getConfig('updateChecksEnabled').then((v) => {
      setAutoUpdate(v !== false)
    }).catch(() => {})
    window.key2pad.getConfig('lanModeEnabled').then((v) => {
      setIsLanModeEnabled(v === true)
    }).catch(() => {})
    window.key2pad.getOverlayMode().then((m) => {
      if (m === 'pill' || m === 'gamepad') setOverlayModeState(m)
    }).catch(() => {})

    if (SHOW_LAN_COOP) {
      // Poll keyboards every 3s while Settings is open, to catch hot-plug
      // without touching the native side (WM_DEVICECHANGE would be cheaper but more invasive).
      window.key2pad.listKeyboards().then(setKeyboards).catch(() => setKeyboards([]))
      const pollId = setInterval(() => {
        window.key2pad.listKeyboards().then((list) => {
          // Update only when the set of paths changed, to avoid constant re-renders.
          setKeyboards((prev) => {
            if (prev.length !== list.length) return list
            const prevPaths = new Set(prev.map((k) => k.path))
            const allMatch = list.every((k) => prevPaths.has(k.path))
            return allMatch ? prev : list
          })
        }).catch(() => {})
      }, 3000)
      return () => clearInterval(pollId)
    }
    return undefined
  }, [SHOW_LAN_COOP])

  const selectedKeyboard = keyboards.find((k) => k.selected) ?? null

  useEffect(() => {
    if (!lanSelected && selectedKeyboard) {
      setLanSelected({ path: selectedKeyboard.path, name: selectedKeyboard.name })
    }
  }, [selectedKeyboard, lanSelected])

  const lanSelectedDisconnected =
    isLanModeEnabled && lanSelected !== null && !keyboards.some((k) => k.path === lanSelected.path)

  const handleOverlayModeChange = async (mode: 'pill' | 'gamepad'): Promise<void> => {
    setOverlayModeState(mode)
    await window.key2pad.setOverlayMode(mode)
  }

  const refreshKeyboards = async (): Promise<void> => {
    const list = await window.key2pad.listKeyboards().catch(() => [])
    setKeyboards(list)
  }

  const handleSelectKeyboard = async (path: string | null, name: string | null): Promise<void> => {
    await window.key2pad.selectKeyboard(path, name)
    if (path && name) setLanSelected({ path, name })
    else setLanSelected(null)
    await refreshKeyboards()
  }

  const handleToggleLanMode = async (): Promise<void> => {
    const next = !isLanModeEnabled
    setIsLanModeEnabled(next)
    await window.key2pad.setConfig('lanModeEnabled', next)
    if (!next) {
      await window.key2pad.selectKeyboard(null, null)
      setLanSelected(null)
      await refreshKeyboards()
    }
  }

  const handleToggleAutoUpdate = async (): Promise<void> => {
    const next = !autoUpdate
    setAutoUpdate(next)
    await window.key2pad.setConfig('updateChecksEnabled', next)
  }

  const handleCheck = async (): Promise<void> => {
    await window.key2pad.checkForUpdates()
  }

  const phase = update?.phase ?? 'idle'
  const lastCheck = update?.lastCheckAt
    ? new Date(update.lastCheckAt).toLocaleString()
    : t('settings.updates.never')

  return (
    <div className="settings-page">
      <header className="settings-page-header">
        <h2 className="settings-page-title">{t('settings.title')}</h2>
        <p className="settings-page-subtitle">{t('settings.subtitle')}</p>
      </header>

      <SettingsCard icon={<IconSettings size={16} />} title={t('settings.general')}>
        <SettingsRow
          label={t('settings.language')}
          desc={t('settings.language.desc')}
        >
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as 'es' | 'en')}
            className="settings-select"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </SettingsRow>
        <SettingsRow
          icon={<IconKeyboard size={18} />}
          label={t('settings.hotkey')}
          desc={t('settings.hotkey.desc')}
        >
          <span className="settings-kbd">F12</span>
        </SettingsRow>
      </SettingsCard>

      <SettingsCard icon={<IconMonitor size={16} />} title={t('settings.overlay')}>
        <SettingsRow
          label={t('settings.overlay.show')}
          desc={t('settings.overlay.desc')}
        >
          <Switch
            checked={overlayVisible}
            onChange={() => onToggleOverlay()}
            ariaLabel={t('settings.overlay.show')}
          />
        </SettingsRow>
        <SettingsRow
          label={t('settings.overlay.style')}
          desc={t('settings.overlay.style.desc')}
        >
          <div className="settings-segmented" role="radiogroup" aria-label={t('settings.overlay.style')}>
            <button
              type="button"
              role="radio"
              aria-checked={overlayMode === 'pill'}
              className={`settings-segmented-btn ${overlayMode === 'pill' ? 'is-active' : ''}`}
              onClick={() => handleOverlayModeChange('pill')}
            >
              Pill
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={overlayMode === 'gamepad'}
              className={`settings-segmented-btn ${overlayMode === 'gamepad' ? 'is-active' : ''}`}
              onClick={() => handleOverlayModeChange('gamepad')}
            >
              Gamepad
            </button>
          </div>
        </SettingsRow>
      </SettingsCard>

      {SHOW_LAN_COOP && (
        <SettingsCard icon={<IconKeyboard size={16} />} title="Input devices">
          <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <SettingsRow
              label="LAN co-op mode"
              desc="Assign one physical keyboard as the controller. The other keyboards stay free for normal use."
            >
              <Switch
                checked={isLanModeEnabled}
                onChange={handleToggleLanMode}
                ariaLabel="LAN co-op mode"
              />
            </SettingsRow>

            {isLanModeEnabled && (
              <>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn btn-secondary" style={{ fontSize: 11, padding: '4px 10px' }} onClick={refreshKeyboards}>
                    Refresh
                  </button>
                </div>

                {keyboards.length === 0 ? (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '8px 12px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px dashed var(--border)' }}>
                    Connect a USB keyboard to enable LAN co-op mode. If one is already
                    connected and does not show up, click &quot;Refresh&quot;. A native rebuild
                    (<code>npx node-gyp rebuild</code>) is needed if you updated the app recently.
                  </div>
                ) : (
                  <>
                    {keyboards.map((kb) => (
                      <label
                        key={kb.path}
                        className={`mk-keyboard-row ${kb.selected ? 'is-active' : ''}`}
                      >
                        <input
                          type="radio"
                          name="mk-keyboard"
                          checked={kb.selected}
                          onChange={() => handleSelectKeyboard(kb.path, kb.name)}
                        />
                        <div className="mk-keyboard-info">
                          <div className="mk-keyboard-name">{kb.name}</div>
                          <div className="mk-keyboard-meta">
                            {kb.vid && kb.pid ? <span className="mono">VID:{kb.vid} PID:{kb.pid}</span> : 'HID device'}
                            <span style={{ marginLeft: 8, opacity: 0.6 }} className="mono">
                              {kb.path.length > 50 ? '…' + kb.path.slice(-46) : kb.path}
                            </span>
                          </div>
                        </div>
                      </label>
                    ))}

                    {lanSelectedDisconnected && lanSelected && (
                      <div
                        className="mk-keyboard-row is-active"
                        style={{ borderColor: 'var(--danger, #ff5252)', opacity: 0.85 }}
                      >
                        <div className="mk-keyboard-info">
                          <div className="mk-keyboard-name" style={{ color: 'var(--danger, #ff5252)' }}>
                            {lanSelected.name}: disconnected
                          </div>
                          <div className="mk-keyboard-meta">
                            <span className="mono">
                              {lanSelected.path.length > 50 ? '…' + lanSelected.path.slice(-46) : lanSelected.path}
                            </span>
                            <span style={{ marginLeft: 8 }}>
                              Reconnect the device or pick another keyboard manually.
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </SettingsCard>
      )}

      <SettingsCard icon={<IconBell size={16} />} title={t('settings.updates')}>
        <SettingsRow
          label={t('settings.updates.autoCheck')}
          desc={t('settings.updates.autoCheck.desc')}
        >
          <Switch
            checked={autoUpdate}
            onChange={handleToggleAutoUpdate}
            ariaLabel={t('settings.updates.autoCheck')}
          />
        </SettingsRow>
        <SettingsRow
          label={t('settings.updates.status')}
          desc={`${t('settings.updates.lastCheck')}: ${lastCheck}`}
        >
          <span className={`badge ${phaseBadge(phase)}`}>{t(phaseTranslationKey(phase))}</span>
        </SettingsRow>

        {update?.newVersion && (phase === 'available' || phase === 'downloading' || phase === 'downloaded') && (
          <SettingsRow label={t('settings.updates.newVersion')}>
            <span className="mono">v{update.newVersion}</span>
          </SettingsRow>
        )}

        {phase === 'downloading' && (
          <SettingsRow label={t('settings.updates.progress')}>
            <span className="mono">{update?.downloadProgress ?? 0}%</span>
          </SettingsRow>
        )}

        <div className="settings-card-footer">
          {(phase === 'idle' || phase === 'not-available' || phase === 'error' || phase === 'checking') && (
            <button
              className="settings-btn-primary"
              onClick={handleCheck}
              disabled={phase === 'checking'}
            >
              <IconRefresh size={14} />
              {phase === 'checking' ? t('settings.updates.checking') : t('settings.updates.check')}
            </button>
          )}
          {phase === 'available' && (
            <button className="settings-btn-primary" onClick={() => window.key2pad.downloadUpdate()}>
              {t('settings.updates.download')} v{update?.newVersion}
            </button>
          )}
          {phase === 'downloaded' && (
            <button className="settings-btn-primary" onClick={() => window.key2pad.installUpdate()}>
              {t('settings.updates.install')}
            </button>
          )}
        </div>

        {update?.error && (
          <div
            className="settings-error"
            style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
          >
            <div>{t('update.toast.error.desc')}</div>
            <button
              type="button"
              className="update-toast-btn-link"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--primary)',
                cursor: 'pointer',
                fontSize: '11px',
                padding: 0,
                textAlign: 'left',
                textDecoration: 'underline'
              }}
              onClick={() => setShowUpdateDetails(!showUpdateDetails)}
            >
              {showUpdateDetails ? t('update.toast.hideDetails') : t('update.toast.showDetails')}
            </button>
            {showUpdateDetails && (
              <pre
                style={{
                  maxHeight: '100px',
                  overflowY: 'auto',
                  fontSize: '9px',
                  fontFamily: 'monospace',
                  background: 'rgba(0,0,0,0.3)',
                  padding: '6px',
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
      </SettingsCard>

      <SettingsCard icon={<IconInfo size={16} />} title={t('settings.about')}>
        <SettingsRow label={t('settings.about.version')}>
          <span className="mono">v{version || '-'}</span>
        </SettingsRow>
        <SettingsRow label={t('settings.about.driver')}>
          <span className="mono">ViGEmBus 1.22.0</span>
        </SettingsRow>
        <SettingsRow label={t('settings.about.controller')}>
          <span>Xbox 360 Virtual</span>
        </SettingsRow>
      </SettingsCard>
    </div>
  )
}

function SettingsCard({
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

function SettingsRow({
  icon,
  label,
  desc,
  children
}: {
  icon?: ReactNode
  label: string
  desc?: string
  children?: ReactNode
}): JSX.Element {
  return (
    <div className="settings-row">
      {icon && <span className="settings-row-icon">{icon}</span>}
      <div className="settings-row-text">
        <div className="settings-row-label">{label}</div>
        {desc && <div className="settings-row-desc">{desc}</div>}
      </div>
      {children && <div className="settings-row-control">{children}</div>}
    </div>
  )
}

function phaseTranslationKey(p: string) {
  switch (p) {
    case 'idle': return 'update.phase.idle' as const
    case 'checking': return 'update.phase.checking' as const
    case 'available': return 'update.phase.available' as const
    case 'not-available': return 'update.phase.notAvailable' as const
    case 'downloading': return 'update.phase.downloading' as const
    case 'downloaded': return 'update.phase.downloaded' as const
    case 'error': return 'update.phase.error' as const
    default: return 'update.phase.idle' as const
  }
}

function phaseBadge(p: string): string {
  switch (p) {
    case 'available':
    case 'downloaded': return 'badge-success'
    case 'downloading':
    case 'checking': return 'badge-warning'
    case 'error': return 'badge-error'
    case 'not-available': return 'badge-neutral'
    default: return 'badge-neutral'
  }
}
