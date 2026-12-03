import { useEffect, useRef, useState } from 'react'
import type { PipelineStatus, DriverStatus, LatencyStats, ProfileMetadata } from '@shared/types'
import { ProfileCombobox } from '../components/ProfileCombobox'
import { useI18n } from '../i18n/I18nProvider'
import { Logo } from '../components/Logo'
import { vkToLabel } from '@shared/keys'
import { usePauseKey } from '../app/usePauseKey'

function IconPlay({ size = 28 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 4 }}>
      <polygon points="5,3 19,12 5,21" />
    </svg>
  )
}

function IconStop({ size = 28 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="4" y="4" width="16" height="16" rx="2.5" />
    </svg>
  )
}

function IconPause({ size = 28 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="4" width="4.5" height="16" rx="1.5" />
      <rect x="14.5" y="4" width="4.5" height="16" rx="1.5" />
    </svg>
  )
}

interface HomePageProps {
  pipelineStatus: PipelineStatus
  pipelineError?: string | null
  onTogglePipeline: () => void
  activeProfileName: string | null
  profiles: ProfileMetadata[]
  selectedProfileId: string | null
  onProfileChange: (id: string) => void
  favorites?: string[]
}

export function HomePage({
  pipelineStatus,
  pipelineError,
  onTogglePipeline,
  activeProfileName,
  profiles,
  selectedProfileId,
  onProfileChange,
  favorites = []
}: HomePageProps): JSX.Element {
  const { t } = useI18n()
  const pauseVk = usePauseKey()
  const [driverStatus, setDriverStatus] = useState<DriverStatus | null>(null)
  const [latency, setLatency] = useState<LatencyStats | null>(null)
  const latencyPollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [antiCheatDismissed, setAntiCheatDismissed] = useState(false)
  const [showAntiCheatWarning, setShowAntiCheatWarning] = useState(false)
  const [dontShowAntiCheat, setDontShowAntiCheat] = useState(false)

  useEffect(() => {
    window.key2pad.getDriverStatus().then(setDriverStatus).catch(console.error)
    window.key2pad.getConfig('antiCheatWarningDismissed').then((v) => {
      setAntiCheatDismissed(v === true)
    }).catch(() => {})
  }, [])

  function handleToggle(): void {
    // The anti-cheat warning shows before every start until the user opts out of it.
    const isStarting = pipelineStatus !== 'running' && pipelineStatus !== 'paused'
    if (isStarting && !antiCheatDismissed) {
      setShowAntiCheatWarning(true)
      return
    }
    onTogglePipeline()
  }

  async function handleAntiCheatConfirm(): Promise<void> {
    if (dontShowAntiCheat) {
      await window.key2pad.setConfig('antiCheatWarningDismissed', true)
      setAntiCheatDismissed(true)
    }
    setShowAntiCheatWarning(false)
    setDontShowAntiCheat(false)
    onTogglePipeline()
  }

  useEffect(() => {
    if (pipelineStatus === 'running') {
      latencyPollRef.current = setInterval(async () => {
        const stats = await window.key2pad.getLatencyStats()
        setLatency(stats)
      }, 1000)
    } else {
      setLatency(null)
    }
    return () => {
      if (latencyPollRef.current) clearInterval(latencyPollRef.current)
    }
  }, [pipelineStatus])

  const isActive = pipelineStatus === 'running' || pipelineStatus === 'paused'
  const toggleClass = isActive
    ? pipelineStatus === 'paused' ? 'toggle-btn paused' : 'toggle-btn active'
    : 'toggle-btn'


  return (
    <div className="home-page">

      <div className="home-brand">
        <Logo size="lg" />
      </div>

      {profiles.length > 0 && !isActive && (
        <div className="home-profile-picker">
          <label className="caption">
            {t('home.profile.label')}
          </label>
          <ProfileCombobox
            profiles={profiles}
            selectedProfileId={selectedProfileId}
            onChange={onProfileChange}
            favorites={favorites}
          />
        </div>
      )}

      <div className="card-hero home-hero">
        <div className="home-hero-status">
          <div className="home-hero-status-label">
            <span className={`home-hero-dot home-hero-dot-${pipelineStatus}`} />
            <span className="caption">{t('home.status.pipeline')}</span>
          </div>
          <div className="home-hero-display">
            {pipelineStatus === 'running' ? t('home.status.pipeline.running')
              : pipelineStatus === 'paused' ? t('home.status.pipeline.paused')
              : pipelineStatus === 'error' ? t('home.status.pipeline.error')
              : t('home.status.pipeline.stopped')}
          </div>
          {isActive && activeProfileName && (
            <div className="home-hero-subtitle body-sm">{activeProfileName}</div>
          )}
        </div>

        <button
          className={`${toggleClass} home-hero-toggle`}
          onClick={handleToggle}
          aria-label={isActive ? t('home.toggle.activeStop') : t('home.toggle.start')}
        >
          {pipelineStatus === 'running' ? <IconStop size={30} />
            : pipelineStatus === 'paused' ? <IconPause size={30} />
            : <IconPlay size={30} />}
        </button>

        <div className="home-hero-meta">
          <div className={`home-meta-pill ${driverStatus?.installed ? 'is-ok' : 'is-error'}`}>
            <span className="caption">{t('home.status.driver')}</span>
            <span className="home-meta-pill-value">
              {driverStatus === null ? '...' : driverStatus.installed ? t('home.status.driver.installed') : t('home.status.driver.missing')}
            </span>
          </div>
          <div className="home-meta-pill">
            <span className="caption">{t('home.status.hotkey')}</span>
            <span className="home-meta-pill-value mono">{vkToLabel(pauseVk)}</span>
          </div>
        </div>
      </div>

      {pipelineStatus === 'error' && (
        <div className="card" style={{ width: '100%', border: '1px solid var(--error)', background: 'rgba(255, 23, 68, 0.08)', backdropFilter: 'blur(10px)', display: 'flex', flexDirection: 'column', gap: 10, padding: 16, borderRadius: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--error)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01" />
            </svg>
            <span className="card-title" style={{ margin: 0, color: 'var(--error)', fontSize: '1.1rem', fontWeight: 600 }}>
              {t('home.status.pipeline.error')}
            </span>
          </div>
          <div className="body-sm" style={{ color: 'var(--text)', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono, monospace)', fontSize: '0.85rem', lineHeight: '1.4', background: 'rgba(0,0,0,0.2)', padding: '10px 12px', borderRadius: 8 }}>
            {pipelineError || t('home.error.fallback')}
          </div>
          <div className="body-xs" style={{ color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: '1.3' }}>
            {t('home.error.hint')}
          </div>
        </div>
      )}

      {/* The backend reports microseconds; shown as ms. */}
      {latency && latency.count > 0 && (() => {
        const usToMs = (us: number): string => (us / 1000).toFixed(2)
        return (
        <div className="card" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span className="card-title" style={{ margin: 0 }}>{t('home.latency.title')}</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {latency.count} {t('home.latency.samples')}
            </span>
          </div>
          <div className="stats-grid">
            <span className="label">{t('home.latency.avg')}</span>
            <span className="value">{usToMs(latency.avgUs)} ms</span>
            <span className="label">P95</span>
            <span className="value" style={{ color: latency.p95Us > 8000 ? 'var(--error)' : 'var(--success)' }}>
              {usToMs(latency.p95Us)} ms
            </span>
            <span className="label">P99</span>
            <span className="value" style={{ color: latency.p99Us > 8000 ? 'var(--error)' : 'var(--success)' }}>
              {usToMs(latency.p99Us)} ms
            </span>
            <span className="label">{t('home.latency.minMax')}</span>
            <span className="value">{usToMs(latency.minUs)} / {usToMs(latency.maxUs)} ms</span>
          </div>
          <div style={{ marginTop: 10, fontSize: 11, color: latency.p95Us > 8000 ? 'var(--error)' : 'var(--success)' }}>
            {latency.p95Us > 8000 ? t('home.latency.exceeds') : t('home.latency.within')}
          </div>
        </div>
        )
      })()}

      {showAntiCheatWarning && (
        <div className="anticheat-modal-backdrop" onClick={() => setShowAntiCheatWarning(false)}>
          <div className="anticheat-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="anticheat-modal-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FFD600" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
              </svg>
            </div>
            <h2 className="anticheat-modal-title">{t('antiCheat.title')}</h2>
            <p className="anticheat-modal-body">
              {t('antiCheat.body')}
              <br /><br />
              <strong>{t('antiCheat.body2')}</strong>
            </p>
            <label className="anticheat-modal-check">
              <input
                type="checkbox"
                checked={dontShowAntiCheat}
                onChange={(e) => setDontShowAntiCheat(e.target.checked)}
              />
              <span>{t('antiCheat.dontShow')}</span>
            </label>
            <div className="anticheat-modal-actions">
              <button
                className="anticheat-modal-cancel"
                onClick={() => { setShowAntiCheatWarning(false); setDontShowAntiCheat(false) }}
              >
                {t('antiCheat.cancel')}
              </button>
              <button
                className="anticheat-modal-confirm"
                onClick={handleAntiCheatConfirm}
              >
                {t('antiCheat.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
