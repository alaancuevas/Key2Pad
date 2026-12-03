import { useState, useEffect, useRef, useCallback } from 'react'
import type { PipelineStatus, ProfileMetadata, IPCChannel, K2PProfile, ProfileTransferResult, ImportPreview } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'
import { TitleBar } from '../components/TitleBar'
import { Sidebar, type Page } from '../components/Sidebar'
import { HomePage } from '../pages/HomePage'
import { ProfilesPage } from '../pages/ProfilesPage'
import { SettingsPage } from '../pages/SettingsPage'
import { SupportPage } from '../pages/SupportPage'
import { ProfileEditorPage } from '../pages/ProfileEditorPage'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ImportConfirm, ExportConfirm } from '../components/TransferDialogs'
import { WizardPage } from '../pages/WizardPage'
import { EulaScreen } from '../components/EulaScreen'
import { EULA_VERSION } from '../legal/eula'
import { UpdateToast } from '../components/UpdateToast'
import { UpdateIndicator } from '../components/UpdateIndicator'
import { useI18n } from '../i18n/I18nProvider'
import { Logo } from '../components/Logo'
import { IconArrowRight, IconLoader } from '../components/icons'
import { vkFromBrowserKey } from '@shared/keys'
import { usePauseKey } from './usePauseKey'

// Exit animations in global.css; with reduced motion the wait is skipped, as the animations are.
const CARD_EXIT_MS = 220
const TOAST_EXIT_MS = 160
function afterMotion(ms: number): Promise<void> {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return new Promise((resolve) => setTimeout(resolve, reduced ? 0 : ms))
}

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
  const [factoryIds, setFactoryIds] = useState<string[]>([])
  const [modifiedIds, setModifiedIds] = useState<string[]>([])
  const [foreignIds, setForeignIds] = useState<string[]>([])
  // Until the flags arrive nothing is known to be foreign, so New and Duplicate stay disabled.
  const [flagsReady, setFlagsReady] = useState(false)
  const [flagsFailed, setFlagsFailed] = useState(false)
  const [importing, setImporting] = useState<{ token: string; preview: ImportPreview } | null>(null)
  const [exporting, setExporting] = useState<{ id: string; profileName: string; authorName: string } | null>(null)
  const [editing, setEditing] = useState<K2PProfile | null>(null)
  const [editorKey, setEditorKey] = useState(0)
  const [editorDirty, setEditorDirty] = useState(false)
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  const [deleting, setDeleting] = useState<ProfileMetadata | null>(null)
  const [toast, setToast] = useState<{ id: string; name: string } | null>(null)
  // Paused while the pointer or the focus is on the toast, so its buttons never vanish under the cursor.
  const [toastHeld, setToastHeld] = useState(false)
  const [toastLeaving, setToastLeaving] = useState(false)
  const [leavingId, setLeavingId] = useState<string | null>(null)
  // A new nonce re-runs the focus even when Settings is already open on the same profile.
  const [focusDeleted, setFocusDeleted] = useState<{ id: string; nonce: number } | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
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

  const refreshProfiles = useCallback(async (): Promise<void> => {
    try {
      const [list, flags] = await Promise.all([window.key2pad.listProfiles(), window.key2pad.getProfileFlags()])
      setProfiles(list)
      if (flags) {
        setFactoryIds(flags.factoryIds)
        setModifiedIds(flags.modifiedIds)
        setForeignIds(flags.foreignIds)
        setFlagsReady(true)
      }
      setSelectedProfileId((current) =>
        current && list.some((p: ProfileMetadata) => p.id === current) ? current : list[0]?.id ?? null
      )
    } catch (err) {
      console.error(err)
    }
  }, [])

  useEffect(() => {
    window.key2pad.getProfileFlags().then((flags) => {
      if (flags) {
        setFactoryIds(flags.factoryIds)
        setModifiedIds(flags.modifiedIds)
        setForeignIds(flags.foreignIds)
        setFlagsReady(true)
      } else {
        setFlagsFailed(true)
      }
    }).catch(() => setFlagsFailed(true))
  }, [])

  // Translated here and not in the request, so it follows the saved language once it loads.
  useEffect(() => {
    if (flagsFailed) setProfileError(t('profiles.error.generic'))
  }, [flagsFailed, t])

  // Removes this toast after its exit animation; a newer toast shown meanwhile stays.
  const dismissToast = (target: { id: string; name: string }): void => {
    setToastLeaving(true)
    void afterMotion(TOAST_EXIT_MS).then(() => {
      setToast((current) => (current === target ? null : current))
      setToastLeaving(false)
      setToastHeld(false)
    })
  }

  useEffect(() => {
    if (!toast || toastHeld) return
    const timer = setTimeout(() => dismissToast(toast), 10000)
    return () => clearTimeout(timer)
  }, [toast, toastHeld])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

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

  // While the hook is installed the pause key also reaches this window: it must not press the
  // focused button or reach the live test.
  const pauseVk = usePauseKey()
  useEffect(() => {
    if (pipelineStatus !== 'running' && pipelineStatus !== 'paused') return undefined
    const block = (e: KeyboardEvent): void => {
      if (vkFromBrowserKey(e.keyCode, e.location) !== pauseVk) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', block, true)
    window.addEventListener('keyup', block, true)
    return () => {
      window.removeEventListener('keydown', block, true)
      window.removeEventListener('keyup', block, true)
    }
  }, [pipelineStatus, pauseVk])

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

  // Leaving the editor with unsaved changes asks first.
  const leaveEditor = (then: () => void): void => {
    if (editing && editorDirty) {
      setPendingLeave(() => then)
      return
    }
    setEditing(null)
    setEditorDirty(false)
    then()
  }

  const openEditor = (profile: K2PProfile): void => {
    setProfileError(null)
    setEditing(profile)
    setEditorDirty(false)
    setEditorKey((k) => k + 1)
  }

  const loadForEditing = async (id: string): Promise<K2PProfile | null> => {
    const profile = (await window.key2pad.getProfile(id)) as K2PProfile | null
    if (!profile) setProfileError(t('profiles.error.generic'))
    return profile ? structuredClone(profile) : null
  }

  const asNewProfile = (source: K2PProfile, name: string): K2PProfile => ({
    ...source,
    metadata: { ...source.metadata, id: '', name: name.slice(0, 64), author: '', createdAt: '', updatedAt: '' }
  })

  const handleNewProfile = async (): Promise<void> => {
    if (!flagsReady) return
    // The controls come from Generic; without it, from one of yours, then a factory one. Never a foreign profile.
    const live = (id: string): boolean => profiles.some((p) => p.id === id)
    const own = profiles.find((p) => !factoryIds.includes(p.id) && !foreignIds.includes(p.id))
    const factory = profiles.find((p) => factoryIds.includes(p.id))
    const templateId = live('default-generic') ? 'default-generic' : own?.id ?? factory?.id ?? ''
    const template = templateId ? await loadForEditing(templateId) : null
    if (!template) return
    const fresh = asNewProfile(template, t('profiles.newName'))
    fresh.metadata = { ...fresh.metadata, description: '', tags: [], game: '', genre: 'general' }
    openEditor(fresh)
  }

  const handleEditProfile = async (id: string): Promise<void> => {
    const profile = await loadForEditing(id)
    if (profile) openEditor(profile)
  }

  const handleDuplicateProfile = async (id: string): Promise<void> => {
    // A copy of a factory or foreign profile would be saved as yours.
    if (!flagsReady || foreignIds.includes(id) || factoryIds.includes(id)) return
    const profile = await loadForEditing(id)
    if (profile) openEditor(asNewProfile(profile, `${profile.metadata.name} ${t('profiles.copySuffix')}`))
  }

  // Canceled and busy are not errors; every other failure maps to a message, never to a file path.
  const transferMessage = (res: ProfileTransferResult): string | null => {
    switch (res.reason) {
      case 'canceled':
      case 'busy':
        return null
      case 'format':
        return t('profiles.transfer.format')
      case 'newer':
        return t('profiles.transfer.newer')
      case 'invalid':
        return `${t('profiles.transfer.invalid')} ${(res.errors ?? []).join(' · ')}`
      case 'too-large':
        return t('profiles.transfer.tooLarge')
      case 'not-found':
        return t('profiles.error.generic')
      case 'factory':
        return t('profiles.transfer.factory')
      case 'foreign':
        return t('profiles.transfer.foreign')
      case 'no-author':
        return t('profiles.transfer.noAuthor')
      case 'duplicate':
        return t('profiles.transfer.duplicate')
      case 'duplicate-trash':
        return t('profiles.transfer.duplicateTrash')
      case 'expired':
        return t('profiles.transfer.expired')
      case 'author-name':
        return t('profiles.transfer.authorName')
      default:
        return t('profiles.transfer.io')
    }
  }

  const failedTransfer: ProfileTransferResult = { success: false, reason: 'io' }

  const showTransferFailure = (res: ProfileTransferResult): void => {
    const message = transferMessage(res)
    if (message) setProfileError(message)
  }

  // Import: the main process reads and keeps the file; the renderer only sees a preview until it confirms.
  const handleImportProfile = async (): Promise<void> => {
    const res = await window.key2pad.importProfile().catch(() => failedTransfer)
    if (res.success && res.token && res.preview) {
      setImporting({ token: res.token, preview: res.preview })
      return
    }
    showTransferFailure(res)
  }

  const cancelImport = (): void => {
    if (importing) void window.key2pad.cancelImport(importing.token).catch(() => undefined)
    setImporting(null)
  }

  const confirmImport = async (): Promise<void> => {
    if (!importing) return
    const { token, preview } = importing
    setImporting(null)
    const res = await window.key2pad.confirmImport(token).catch(() => failedTransfer)
    if (res.success) {
      await refreshProfiles()
      setNotice(t('profiles.transfer.imported').split('{name}').join(preview.name))
      return
    }
    showTransferFailure(res)
  }

  const handleExportProfile = async (id: string): Promise<void> => {
    const res = await window.key2pad.checkExport(id).catch(() => failedTransfer)
    if (res.success) {
      setExporting({ id, profileName: res.profileName ?? '', authorName: res.authorName ?? '' })
      return
    }
    showTransferFailure(res)
  }

  const confirmExport = async (authorName: string): Promise<void> => {
    if (!exporting) return
    const { id } = exporting
    setExporting(null)
    const res = await window.key2pad.exportProfile(id, authorName).catch(() => failedTransfer)
    if (res.success) {
      await refreshProfiles()
      setNotice(t('profiles.transfer.exported'))
      return
    }
    showTransferFailure(res)
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    const { id, name } = deleting
    setDeleting(null)
    setLeavingId(id)
    await afterMotion(CARD_EXIT_MS)
    const res = await window.key2pad.deleteProfile(id).catch(() => ({ success: false, errors: [] as string[] }))
    if (res.success) {
      setFavorites((f) => f.filter((x) => x !== id))
      setToastLeaving(false)
      setToast({ id, name })
    } else {
      setProfileError((res.errors ?? []).join(' · ') || t('profiles.error.generic'))
    }
    await refreshProfiles()
    setLeavingId(null)
  }

  const viewDeleted = (): void => {
    if (!toast) return
    const { id } = toast
    dismissToast(toast)
    leaveEditor(() => {
      setFocusDeleted({ id, nonce: Date.now() })
      setPage('settings')
    })
  }

  const undoDelete = async (): Promise<void> => {
    if (!toast) return
    const { id } = toast
    dismissToast(toast)
    const res = await window.key2pad.restoreProfile(id)
    if (!res.success) setProfileError((res.errors ?? []).join(' · ') || t('profiles.error.generic'))
    await refreshProfiles()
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
            onNavigate={(next) => leaveEditor(() => setPage(next))}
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
            {page === 'profiles' && editing && (
              <ProfileEditorPage
                key={editorKey}
                initial={editing}
                isFactory={factoryIds.includes(editing.metadata.id)}
                isForeign={foreignIds.includes(editing.metadata.id)}
                pipelineStatus={pipelineStatus}
                onClose={() => leaveEditor(() => undefined)}
                onSaved={() => { void refreshProfiles() }}
                onDirtyChange={setEditorDirty}
              />
            )}
            {page === 'profiles' && !editing && (
              <ProfilesPage
                profiles={profiles}
                activeProfileId={activeProfileId}
                onActivate={handleActivateProfile}
                pipelineRunning={pipelineStatus === 'running'}
                favorites={favorites}
                onToggleFavorite={handleToggleFavorite}
                factoryIds={factoryIds}
                modifiedIds={modifiedIds}
                foreignIds={foreignIds}
                leavingId={leavingId}
                copyReady={flagsReady}
                onNew={() => { void handleNewProfile() }}
                onEdit={(id) => { void handleEditProfile(id) }}
                onDuplicate={(id) => { void handleDuplicateProfile(id) }}
                onExport={(id) => { void handleExportProfile(id) }}
                onImport={() => { void handleImportProfile() }}
                onDelete={(id) => setDeleting(profiles.find((p) => p.id === id) ?? null)}
              />
            )}
            {page === 'settings' && (
              <SettingsPage
                overlayVisible={!!overlayVisible}
                onToggleOverlay={handleToggleOverlay}
                profiles={profiles}
                modifiedIds={modifiedIds}
                focusDeleted={focusDeleted}
                onFocusDeletedHandled={() => setFocusDeleted(null)}
                onProfilesChanged={() => { void refreshProfiles() }}
                pipelineStatus={pipelineStatus}
              />
            )}
            {page === 'support' && <SupportPage />}
          </main>
        </div>
        <UpdateToast />
        {profileError && (
          <div className="profile-toast is-error" role="alert">
            <span>{profileError}</span>
            <button type="button" className="profile-toast-btn" onClick={() => setProfileError(null)}>×</button>
          </div>
        )}
        {toast && !profileError && (
          <div
            className={toastLeaving ? 'profile-toast is-deleted is-leaving' : 'profile-toast is-deleted'}
            role="status"
            onMouseEnter={() => setToastHeld(true)}
            onMouseLeave={() => setToastHeld(false)}
            onFocus={() => setToastHeld(true)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setToastHeld(false) }}
          >
            <div className="profile-toast-text">
              <span>{t('profiles.deleted.toast').split('{name}').join(toast.name)}</span>
              <span className="profile-toast-sub">{t('profiles.deleted.where')}</span>
            </div>
            <div className="profile-toast-actions">
              <button type="button" className="profile-toast-action" onClick={() => { void undoDelete() }}>
                {t('profiles.deleted.undo')}
              </button>
              <button type="button" className="profile-toast-action is-accent" onClick={viewDeleted}>
                {t('profiles.deleted.view')}
                <IconArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
        {notice && !profileError && !toast && (
          <div className="profile-toast" role="status">
            <span>{notice}</span>
          </div>
        )}
        {deleting && (
          <ConfirmDialog
            title={t('profiles.delete.title').split('{name}').join(deleting.name)}
            detail={t('profiles.delete.detail')}
            confirmLabel={t('profiles.delete.confirm')}
            cancelLabel={t('profiles.delete.cancel')}
            onCancel={() => setDeleting(null)}
            onConfirm={() => { void confirmDelete() }}
          />
        )}
        {importing && (
          <ImportConfirm preview={importing.preview} onCancel={cancelImport} onConfirm={() => { void confirmImport() }} />
        )}
        {exporting && (
          <ExportConfirm
            profileName={exporting.profileName}
            initialAuthor={exporting.authorName}
            onCancel={() => setExporting(null)}
            onConfirm={(name) => { void confirmExport(name) }}
          />
        )}
        {pendingLeave && (
          <ConfirmDialog
            title={t('editor.leave.title')}
            detail={t('editor.leave.detail')}
            confirmLabel={t('editor.leave.confirm')}
            cancelLabel={t('editor.leave.cancel')}
            onCancel={() => setPendingLeave(null)}
            onConfirm={() => {
              const next = pendingLeave
              setPendingLeave(null)
              setEditing(null)
              setEditorDirty(false)
              next()
            }}
          />
        )}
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
