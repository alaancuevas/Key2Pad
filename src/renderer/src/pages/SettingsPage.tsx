import { useState, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import {
  IconSettings,
  IconMonitor,
  IconBell,
  IconInfo,
  IconKeyboard,
  IconRefresh,
  IconTrash,
  IconEdit,
  IconLayers,
  IconArrowLeft,
  IconChevronRight,
  IconScale,
  IconFileText
} from '../components/icons'
import { LegalModal, type LegalDoc } from '../components/LegalModal'
import { IPC_CHANNELS } from '@shared/types'
import type { IPCChannel, KeyboardDevice, KeyboardEventPayload, PipelineStatus, ProfileMetadata } from '@shared/types'
import { vkFromBrowserKey, vkToLabel } from '@shared/keys'
import { DEFAULT_PAUSE_VK, isRiskyPauseKey, pauseKeyRejection } from '@shared/pause-key'
import { publishPauseKey, usePauseKey } from '../app/usePauseKey'
import { useI18n } from '../i18n/I18nProvider'
import { LANGUAGES } from '../i18n/translations'
import { useUpdate } from '../app/UpdateProvider'
import { Switch } from '../components/Switch'
import { ConfirmDialog } from '../components/ConfirmDialog'

interface SettingsPageProps {
  overlayVisible: boolean
  onToggleOverlay: () => void
  profiles: ProfileMetadata[]
  modifiedIds: string[]
  /** Opens Deleted profiles with this profile first and marked; a new nonce repeats it. */
  focusDeleted?: { id: string; nonce: number } | null
  /** Called once the request is applied, so coming back to Settings later does not reopen the list. */
  onFocusDeletedHandled?: () => void
  onProfilesChanged: () => void
  pipelineStatus: PipelineStatus
}

export function SettingsPage({ overlayVisible, onToggleOverlay, profiles, modifiedIds, focusDeleted, onFocusDeletedHandled, onProfilesChanged, pipelineStatus }: SettingsPageProps): JSX.Element {
  const { t, lang, setLang } = useI18n()
  const { state: update, version } = useUpdate()
  const [autoUpdate, setAutoUpdate] = useState<boolean>(true)
  const [overlayMode, setOverlayModeState] = useState<'pill' | 'gamepad'>('pill')
  const [keyboards, setKeyboards] = useState<KeyboardDevice[]>([])
  const [showUpdateDetails, setShowUpdateDetails] = useState(false)
  const [isLanModeEnabled, setIsLanModeEnabled] = useState<boolean>(false)
  const [lanSelected, setLanSelected] = useState<{ path: string; name: string } | null>(null)
  const [subview, setSubview] = useState<'deleted' | 'modified' | null>(null)
  const [deleted, setDeleted] = useState<ProfileMetadata[]>([])

  const SHOW_LAN_COOP = false
  const modified = profiles.filter((p) => modifiedIds.includes(p.id))

  const [markedId, setMarkedId] = useState<string | null>(null)
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(null)

  const loadDeleted = (): void => {
    window.key2pad.listDeletedProfiles().then(setDeleted).catch(() => setDeleted([]))
  }
  // Reloads whenever the live list changes, so a delete or restore elsewhere shows here too.
  useEffect(loadDeleted, [profiles])

  useEffect(() => {
    if (!focusDeleted) return
    loadDeleted()
    setSubview('deleted')
    setMarkedId(focusDeleted.id)
    onFocusDeletedHandled?.()
    // focusDeleted is a new object on every request from the toast, so each one runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusDeleted])

  useEffect(() => {
    if (!markedId) return
    const timer = setTimeout(() => setMarkedId(null), 4000)
    return () => clearTimeout(timer)
  }, [markedId])
  const profilesChanged = (): void => {
    loadDeleted()
    onProfilesChanged()
  }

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

  if (subview) {
    return (
      <ProfileListView
        kind={subview}
        items={subview === 'deleted' ? deleted : modified}
        markedId={subview === 'deleted' ? markedId : null}
        onBack={() => setSubview(null)}
        onChanged={profilesChanged}
      />
    )
  }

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
        <PauseKeyRow pipelineStatus={pipelineStatus} />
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

      <SettingsCard icon={<IconLayers size={16} />} title={t('settings.profiles')}>
        <NavRow
          icon={<IconTrash size={16} />}
          label={t('settings.deleted.title')}
          desc={t('settings.deleted.desc')}
          count={deleted.length}
          onOpen={() => setSubview('deleted')}
        />
        <NavRow
          icon={<IconEdit size={16} />}
          label={t('settings.modified.title')}
          desc={t('settings.modified.desc')}
          count={modified.length}
          onOpen={() => setSubview('modified')}
        />
      </SettingsCard>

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

      <SettingsCard icon={<IconScale size={16} />} title={t('settings.legal')}>
        <div className="settings-actions-grid">
          <button type="button" className="settings-action-card" onClick={() => setLegalDoc('terms')}>
            <IconFileText size={20} />
            <div className="settings-action-card-text">
              <div className="settings-action-card-title">{t('settings.legal.terms')}</div>
              <div className="settings-action-card-desc">{t('settings.legal.terms.desc')}</div>
            </div>
          </button>
          <button type="button" className="settings-action-card" onClick={() => setLegalDoc('privacy')}>
            <IconFileText size={20} />
            <div className="settings-action-card-text">
              <div className="settings-action-card-title">{t('settings.legal.privacy')}</div>
              <div className="settings-action-card-desc">{t('settings.legal.privacy.desc')}</div>
            </div>
          </button>
        </div>
      </SettingsCard>
      {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}
    </div>
  )
}

// Capture follows the editor: from the hook while paused, from the browser while stopped,
// never while running (the hook swallows the keyboard).
function PauseKeyRow({ pipelineStatus }: { pipelineStatus: PipelineStatus }): JSX.Element {
  const { t } = useI18n()
  const pauseVk = usePauseKey()
  const [capturing, setCapturing] = useState(false)
  const [candidate, setCandidate] = useState<{ vk: number; risky: boolean; usedBy: string[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const running = pipelineStatus === 'running'

  const apply = async (vk: number): Promise<void> => {
    setCandidate(null)
    try {
      const res = await window.key2pad.setPauseKey(vk)
      if (res.success) publishPauseKey(vk)
      else setError(t('settings.hotkey.reject.invalid'))
    } catch {
      setError(t('profiles.error.generic'))
    }
  }

  const choose = async (vk: number): Promise<void> => {
    setCapturing(false)
    if (vk === pauseVk) return
    const reason = pauseKeyRejection(vk)
    if (reason) {
      setError(t(`settings.hotkey.reject.${reason}`))
      return
    }
    const usedBy = await window.key2pad.pauseKeyUsage(vk).catch(() => [] as string[])
    const risky = isRiskyPauseKey(vk)
    if (risky || usedBy.length > 0) setCandidate({ vk, risky, usedBy })
    else await apply(vk)
  }

  useEffect(() => {
    if (running) setCapturing(false)
  }, [running])

  useEffect(() => {
    if (!capturing || running) return undefined
    if (pipelineStatus === 'paused') {
      void window.key2pad.setKeyCapture(true)
      // Pressing the current pause key resumes in the hook first; the running state then ends the capture.
      const onHookKey = (...args: unknown[]): void => {
        const ev = args[0] as KeyboardEventPayload
        if (!ev || !ev.isDown || ev.isPauseToggle) return
        void choose(ev.vkCode)
      }
      const swallow = (e: KeyboardEvent): void => {
        e.preventDefault()
        e.stopPropagation()
      }
      window.key2pad.on(IPC_CHANNELS.KEYBOARD_EVENT as IPCChannel, onHookKey)
      window.addEventListener('keydown', swallow, true)
      return () => {
        void window.key2pad.setKeyCapture(false)
        window.key2pad.off(IPC_CHANNELS.KEYBOARD_EVENT as IPCChannel, onHookKey)
        window.removeEventListener('keydown', swallow, true)
      }
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      void choose(vkFromBrowserKey(e.keyCode, e.location))
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
    // choose reads pauseVk; capture restarts when it changes.
  }, [capturing, running, pipelineStatus, pauseVk])

  const label = candidate ? vkToLabel(candidate.vk) : ''
  const detail = candidate
    ? [
        candidate.risky ? t('settings.hotkey.confirm.risky') : '',
        candidate.usedBy.length > 0
          ? t('settings.hotkey.confirm.used')
              .split('{n}').join(String(candidate.usedBy.length))
              .split('{names}').join(candidate.usedBy.slice(0, 3).join(', ') + (candidate.usedBy.length > 3 ? '…' : ''))
          : ''
      ].filter(Boolean).join(' ')
    : ''

  return (
    <>
      <SettingsRow
        icon={<IconKeyboard size={18} />}
        label={t('settings.hotkey')}
        desc={running ? t('settings.hotkey.running') : t('settings.hotkey.desc')}
      >
        <div className="settings-row-actions">
          {capturing ? (
            <>
              <span className="settings-hotkey-waiting" role="status">{t('settings.hotkey.press')}</span>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setCapturing(false)}>
                {t('settings.hotkey.cancel')}
              </button>
            </>
          ) : (
            <>
              <span className="settings-kbd">{vkToLabel(pauseVk)}</span>
              {pauseVk !== DEFAULT_PAUSE_VK && (
                <button type="button" className="btn btn-sm btn-secondary" disabled={running} onClick={() => void apply(DEFAULT_PAUSE_VK)}>
                  {t('settings.hotkey.reset')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                disabled={running}
                onClick={() => {
                  setError(null)
                  setCapturing(true)
                }}
              >
                {t('settings.hotkey.change')}
              </button>
            </>
          )}
        </div>
      </SettingsRow>
      {error && <div className="settings-error" role="alert">{error}</div>}
      {candidate && (
        <ConfirmDialog
          title={t('settings.hotkey.confirm.title').split('{key}').join(label)}
          detail={detail}
          confirmLabel={t('settings.hotkey.confirm.ok').split('{key}').join(label)}
          cancelLabel={t('settings.hotkey.cancel')}
          onCancel={() => setCandidate(null)}
          onConfirm={() => void apply(candidate.vk)}
        />
      )}
    </>
  )
}

function NavRow({
  icon,
  label,
  desc,
  count,
  onOpen
}: {
  icon: ReactNode
  label: string
  desc: string
  count: number
  onOpen: () => void
}): JSX.Element {
  return (
    <button type="button" className="settings-row settings-nav-row" onClick={onOpen}>
      <span className="settings-row-icon">{icon}</span>
      <span className="settings-row-text">
        <span className="settings-row-label">{label}</span>
        <span className="settings-row-desc">{desc}</span>
      </span>
      <span className="settings-nav-count">{count}</span>
      <IconChevronRight size={16} />
    </button>
  )
}

// Deleted and modified profiles live on their own screen so Settings stays short however many there are.
function ProfileListView({
  kind,
  items,
  markedId,
  onBack,
  onChanged
}: {
  kind: 'deleted' | 'modified'
  items: ProfileMetadata[]
  /** The profile just deleted from the toast: listed first, outlined and labelled for a few seconds. */
  markedId?: string | null
  onBack: () => void
  onChanged: () => void
}): JSX.Element {
  const { t } = useI18n()
  const markedRef = useRef<HTMLDivElement>(null)
  const ordered = markedId ? [...items.filter((p) => p.id === markedId), ...items.filter((p) => p.id !== markedId)] : items
  useEffect(() => {
    markedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [markedId, items.length])
  const [purging, setPurging] = useState<ProfileMetadata | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: Promise<{ success: boolean; errors?: string[] }>): Promise<void> => {
    setError(null)
    try {
      const res = await action
      if (!res.success) setError((res.errors ?? []).join(' · ') || t('profiles.error.generic'))
    } catch {
      setError(t('profiles.error.generic'))
    }
    onChanged()
  }

  const title = kind === 'deleted' ? t('settings.deleted.title') : t('settings.modified.title')
  const empty = kind === 'deleted' ? t('settings.deleted.empty') : t('settings.modified.empty')

  return (
    <div className="settings-page">
      <header className="settings-page-header">
        <button type="button" className="editor-back" onClick={onBack}>
          <IconArrowLeft size={16} />
          {t('settings.title')}
        </button>
        <h2 className="settings-page-title">
          {title} <span className="settings-page-count">{items.length}</span>
        </h2>
      </header>

      <section className="settings-card">
        <div className="settings-card-body">
          {items.length === 0 && <SettingsRow label={empty} />}
          {kind === 'deleted' &&
            ordered.map((p) => (
              <SettingsRow
                key={p.id}
                label={p.name}
                rowRef={p.id === markedId ? markedRef : undefined}
                className={p.id === markedId ? 'is-fresh' : undefined}
                badge={p.id === markedId ? <span className="settings-row-badge">{t('settings.deleted.fresh')}</span> : undefined}
              >
                <div className="settings-row-actions">
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary is-danger-text"
                    onClick={() => setPurging(p)}
                  >
                    {t('settings.deleted.purge')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => run(window.key2pad.restoreProfile(p.id))}
                  >
                    {t('settings.deleted.restore')}
                  </button>
                </div>
              </SettingsRow>
            ))}
          {kind === 'modified' &&
            items.map((p) => (
              <SettingsRow key={p.id} label={p.name}>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => run(window.key2pad.resetDefaultProfile(p.id))}
                >
                  {t('settings.modified.reset')}
                </button>
              </SettingsRow>
            ))}
        </div>
      </section>
      {error && (
        <div className="settings-error" role="alert">
          {error}
        </div>
      )}
      {purging && (
        <ConfirmDialog
          title={t('settings.deleted.purge.title').split('{name}').join(purging.name)}
          detail={t('settings.deleted.purge.detail')}
          confirmLabel={t('settings.deleted.purge')}
          cancelLabel={t('profiles.delete.cancel')}
          onCancel={() => setPurging(null)}
          onConfirm={() => {
            const id = purging.id
            setPurging(null)
            void run(window.key2pad.purgeProfile(id))
          }}
        />
      )}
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
  badge,
  className,
  rowRef,
  children
}: {
  icon?: ReactNode
  label: string
  desc?: string
  badge?: ReactNode
  className?: string
  rowRef?: RefObject<HTMLDivElement>
  children?: ReactNode
}): JSX.Element {
  return (
    <div ref={rowRef} className={className ? `settings-row ${className}` : 'settings-row'}>
      {icon && <span className="settings-row-icon">{icon}</span>}
      <div className="settings-row-text">
        <div className="settings-row-label">
          {label}
          {badge}
        </div>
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
