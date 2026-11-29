import { useState, useEffect, useRef } from 'react'
import type { PipelineStatus, ProfileMetadata, IPCChannel } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'
import { TitleBar } from '../components/TitleBar'
import { Sidebar, type Page } from '../components/Sidebar'
import { HomePage } from '../pages/HomePage'
import { ProfilesPage } from '../pages/ProfilesPage'
import { SettingsPage } from '../pages/SettingsPage'
import { HelpPage } from '../pages/HelpPage'
import { WizardPage } from '../pages/WizardPage'
import { EulaScreen } from '../components/EulaScreen'
import { EULA_VERSION } from '../legal/eula'
import { UpdateToast } from '../components/UpdateToast'
import { UpdateIndicator } from '../components/UpdateIndicator'
import { useI18n } from '../i18n/I18nProvider'
import { Logo } from '../components/Logo'
import { IconLoader } from '../components/icons'

// Guard wrapper: detect if running outside Electron (e.g. browser preview)
export function App(): JSX.Element {
  if (typeof window.key2pad === 'undefined') {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        height: '100vh', background: '#1A1A2E', color: '#B0B0C0', fontFamily: 'system-ui', gap: 12
      }}>
        <div style={{ fontSize: 28, fontWeight: 700, color: '#fff' }}>Key2Pad</div>
        <div style={{ fontSize: 14, opacity: 0.7 }}>This app requires the Electron runtime.</div>
        <div style={{ fontSize: 12, opacity: 0.5, marginTop: 4 }}>Run <code style={{ background: '#2a2a3e', padding: '2px 6px', borderRadius: 4 }}>npm run dev</code> and open the Electron window.</div>
      </div>
    )
  }
  return <AppInner />
}

function AppInner(): JSX.Element {
  const { t } = useI18n()
  const [showWizard, setShowWizard] = useState<boolean | null>(null) // null = loading
  const [needsEulaReAccept, setNeedsEulaReAccept] = useState<boolean | null>(null)
  const [booting, setBooting] = useState<boolean>(true)
  const [bootFadeOut, setBootFadeOut] = useState<boolean>(false)
  const [page, setPage] = useState<Page>('home')
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus>('stopped')
  const [pipelineError, setPipelineError] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<ProfileMetadata[]>([])
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null)
  const [activeProfileName, setActiveProfileName] = useState<string | null>(null)
  // Starts true to match DEFAULT_CONFIG.overlayEnabled, so the UI does not flash "disabled" while the config loads.
  const [overlayVisible, setOverlayVisible] = useState<boolean>(true)
  const [favorites, setFavorites] = useState<string[]>([])
  const [showCloseConfirm, setShowCloseConfirm] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const initialLoadingDone = showWizard !== null && needsEulaReAccept !== null

  useEffect(() => {
    if (initialLoadingDone && booting && !bootFadeOut) {
      setBootFadeOut(true)
      const timer = setTimeout(() => {
        setBooting(false)
      }, 400) // matches the CSS fade-out duration
      return () => clearTimeout(timer)
    }
  }, [initialLoadingDone, booting, bootFadeOut])

  useEffect(() => {
    const onConfirmClose = (): void => { setShowCloseConfirm(true) }
    window.key2pad.on(IPC_CHANNELS.APP_CONFIRM_CLOSE as IPCChannel, onConfirmClose)
    return () => { window.key2pad.off(IPC_CHANNELS.APP_CONFIRM_CLOSE as IPCChannel, onConfirmClose) }
  }, [])

  useEffect(() => {
    window.key2pad.getConfig('overlayEnabled').then((enabled) => {
      setOverlayVisible(enabled !== false)
    }).catch(() => setOverlayVisible(true))
  }, [])

  useEffect(() => {
    window.key2pad.getConfig('wizardCompleted').then((completed) => {
      setShowWizard(!completed)
    }).catch(() => setShowWizard(true))

    // A new EULA version forces re-acceptance.
    window.key2pad.getConfig('eulaAcceptedVersion').then((accepted) => {
      setNeedsEulaReAccept(accepted !== EULA_VERSION)
    }).catch(() => setNeedsEulaReAccept(true))

    window.key2pad.getConfig('favoriteProfileIds').then((favs) => {
      if (Array.isArray(favs)) setFavorites(favs)
    }).catch(console.error)
  }, [])

  useEffect(() => {
    window.key2pad.listProfiles().then(async (list: ProfileMetadata[]) => {
      setProfiles(list)
      if (list.length > 0) {
        const lastId = await window.key2pad.getConfig('lastProfileId') as string | null
        if (lastId && list.some(p => p.id === lastId)) {
          setSelectedProfileId(lastId)
        } else {
          setSelectedProfileId(list[0].id)
        }
      }
    }).catch(console.error)
  }, [])

  useEffect(() => {
    window.key2pad.getPipelineStatus().then((state) => {
      setPipelineStatus(state.status)
      if (state.error) setPipelineError(state.error)
    }).catch(console.error)
  }, [])

  useEffect(() => {
    if (pipelineStatus === 'running' || pipelineStatus === 'paused' || pipelineStatus === 'error') {
      pollRef.current = setInterval(async () => {
        const state = await window.key2pad.getPipelineStatus()
        setPipelineStatus(state.status)
        if (state.error) {
          setPipelineError(state.error)
        } else {
          setPipelineError(null)
        }
      }, 500)
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [pipelineStatus])

  const handleWizardComplete = async (profileId: string): Promise<void> => {
    await window.key2pad.setConfig('wizardCompleted', true)
    await window.key2pad.setConfig('lastProfileId', profileId)
    setSelectedProfileId(profileId)
    setShowWizard(false)
  }

  const handleToggle = async (): Promise<void> => {
    if (pipelineStatus === 'running' || pipelineStatus === 'paused') {
      await window.key2pad.stopPipeline()
      setPipelineStatus('stopped')
      setActiveProfileId(null)
      setActiveProfileName(null)
    } else {
      const id = selectedProfileId ?? profiles[0]?.id
      if (!id) return
      const result = await window.key2pad.startPipeline(id)
      if (result.success === true) {
        setPipelineError(null)
        setPipelineStatus('running')
        setActiveProfileId(id)
        setActiveProfileName(profiles.find((p) => p.id === id)?.name ?? null)
      } else {
        setPipelineError(result.error || 'Failed to start pipeline')
        setPipelineStatus('error')
      }
    }
  }

  const handleToggleOverlay = async (): Promise<void> => {
    const visible = await window.key2pad.toggleOverlay()
    setOverlayVisible(visible)
  }

  const handleProfileChange = (id: string): void => {
    setSelectedProfileId(id)
    window.key2pad.setConfig('lastProfileId', id)
  }

  const handleActivateProfile = async (id: string): Promise<void> => {
    setSelectedProfileId(id)
    if (pipelineStatus === 'running') {
      await window.key2pad.loadProfile(id)
      setActiveProfileId(id)
      setActiveProfileName(profiles.find((p) => p.id === id)?.name ?? null)
    }
  }

  const handleToggleFavorite = (id: string): void => {
    // The side effect runs outside the state updater so StrictMode does not fire it twice.
    const isFav = favorites.includes(id)
    const newFavs = isFav ? favorites.filter((p) => p !== id) : [...favorites, id]
    setFavorites(newFavs)
    window.key2pad.setConfig('favoriteProfileIds', newFavs).catch(console.error)
  }

  const handleEulaReAccept = async (): Promise<void> => {
    await window.key2pad.setConfig('eulaAcceptedVersion', EULA_VERSION)
    await window.key2pad.setConfig('eulaAcceptedAt', new Date().toISOString())
    setNeedsEulaReAccept(false)
  }

  // The close confirmation modal must render in every layout (wizard, EULA, main).
  const closeConfirmModal = showCloseConfirm ? (
    <div className="close-modal-backdrop" onClick={() => setShowCloseConfirm(false)}>
      <div className="close-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="close-modal-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FF1744" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </div>
        <div className="close-modal-title">{t('closeModal.title')}</div>
        <div className="close-modal-detail">{t('closeModal.detail')}</div>
        <div className="close-modal-actions">
          <button className="close-modal-cancel" onClick={() => setShowCloseConfirm(false)}>{t('closeModal.cancel')}</button>
          <button className="close-modal-confirm" onClick={() => window.key2pad.quit()}>{t('closeModal.confirm')}</button>
        </div>
      </div>
    </div>
  ) : null

  let mainContent: JSX.Element

  if (showWizard === null || needsEulaReAccept === null) {
    // Still loading configs, render blank container (bootLoader will cover it)
    mainContent = <div className="app-layout" />
  } else if (showWizard) {
    mainContent = (
      <>
        <UpdateIndicator />
        <WizardPage onComplete={handleWizardComplete} />
      </>
    )
  } else if (needsEulaReAccept) {
    mainContent = (
      <>
        <UpdateIndicator />
        <div className="wizard-backdrop">
          <div className="wizard-container">
            <EulaScreen
              onAccept={handleEulaReAccept}
              variant="wizard-step"
              reAcceptance
            />
          </div>
        </div>
      </>
    )
  } else {
    mainContent = (
      <>
        <UpdateIndicator />
        <TitleBar />
        <div className="app-layout">
          <Sidebar
            currentPage={page}
            onNavigate={setPage}
            pipelineStatus={pipelineStatus}
          />
          <main className="content">
            {page === 'home' && (
              <HomePage
                pipelineStatus={pipelineStatus}
                pipelineError={pipelineError}
                onTogglePipeline={handleToggle}
                activeProfileName={activeProfileName}
                profiles={profiles}
                selectedProfileId={selectedProfileId}
                onProfileChange={handleProfileChange}
                favorites={favorites}
              />
            )}
            {page === 'profiles' && (
              <ProfilesPage
                profiles={profiles}
                activeProfileId={activeProfileId}
                onActivate={handleActivateProfile}
                pipelineRunning={pipelineStatus === 'running'}
                favorites={favorites}
                onToggleFavorite={handleToggleFavorite}
              />
            )}
            {page === 'settings' && (
              <SettingsPage
                overlayVisible={!!overlayVisible}
                onToggleOverlay={handleToggleOverlay}
              />
            )}
            {page === 'help' && <HelpPage />}
          </main>
        </div>
        <UpdateToast />
      </>
    )
  }

  const bootLoader = booting ? (
    <div className={`wizard-backdrop${bootFadeOut ? ' fade-out' : ''}`}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '24px',
        animation: 'fade-in 0.3s ease'
      }}>
        <div style={{ transform: 'scale(1.2)', marginBottom: '8px' }}>
          <Logo size="lg" />
        </div>
        
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          padding: '12px 20px',
          borderRadius: '12px',
          boxShadow: 'var(--shadow-lg)'
        }}>
          <IconLoader size={18} style={{ color: 'var(--primary)' }} />
          <span style={{
            fontSize: '14px',
            fontWeight: 500,
            color: 'var(--text-primary)',
            fontFamily: 'system-ui, sans-serif'
          }}>
            {t('auth.startingApp')}
          </span>
        </div>
      </div>
    </div>
  ) : null

  return (
    <>
      {mainContent}
      {bootLoader}
      {closeConfirmModal}
    </>
  )
}
