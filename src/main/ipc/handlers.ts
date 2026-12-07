import { app, ipcMain, BrowserWindow, dialog } from 'electron'
import { promises as fsPromises } from 'node:fs'
import { join } from 'node:path'
import {
  IPC_CHANNELS,
  type PipelineState,
  type DriverStatus,
  type LatencyStats,
  type KeyboardEventPayload,
  type K2PProfile,
  type ProfileActionResult,
  type ProfileFlags,
  type ProfileTransferResult
} from '@shared/types'
import { ProfileManager } from '../services/profile-manager'
import { runRampMigration } from '../services/ramp-migration'
import { MAX_PROFILE_FILE_BYTES } from '../services/k2p-format'
import { exportBuffer, exportFileName, isInsideDir, readBounded, readImport } from '../services/profile-transfer'
import {
  PendingImport,
  assignedKeyCount,
  cleanAuthorName,
  exportRejection,
  importRejection,
  isForeign,
  isUuidV4,
  mergeForEditor,
  prepareImport,
  shareIdClash,
  stampForExport
} from '../services/authorship'
import { randomUUID } from 'node:crypto'
import { DEFAULT_PROFILES } from '../services/default-profiles'
import {
  installMissingDefaults,
  isFactoryId,
  factoryCopy,
  withId,
  withoutId
} from '../services/default-sync'
import { isTrustedSender } from './sender-guard'
import { ALLOWED_CONFIG_KEYS, profileUsesKey } from '../services/pause-key'
import { DEFAULT_PAUSE_VK, effectivePauseKey, pauseKeyRejection } from '@shared/pause-key'
import { profileToNativeMapping, profileToSuppressedKeys } from '../services/profile-to-native'
import { ConfigManager } from '../services/config-manager'
import { installDriver, isDriverBundled } from '../services/driver-installer'
import {
  applyIsolation,
  removeIsolation,
  unhideKeyboard,
  isHidHideInstalled,
  installHidHide
} from '../services/hidhide-manager'
import { updateTrayStatus } from '../windows/tray'
import { UpdaterManager } from '../services/updater-manager'
import {
  createOverlayWindow,
  toggleOverlayWindow,
  isOverlayEnabled,
  setOverlayEnabled,
  startPolling,
  stopPolling,
  sendOverlayStatus,
  destroyOverlayWindow,
  getOverlayMode,
  setOverlayMode
} from '../windows/overlay'

 
const native = require('../../build/Release/key2pad_native.node') as {
  loadMapping(mapping: unknown): boolean
  startPipeline(): boolean
  stopPipeline(): void
  getPipelineStatus(): { running: boolean; controllerConnected: boolean; paused: boolean; highResTimer: boolean }
  setHotkey(vk: number): number
  getGamepadState(): {
    buttons: number
    leftTrigger: number
    rightTrigger: number
    leftStickX: number
    leftStickY: number
    rightStickX: number
    rightStickY: number
  }
  setSuppressedKeys(keys: number[]): void
  getLatencyStats(): LatencyStats
  resetLatencyStats(): void
  enumerateKeyboards(): Array<{ path: string; name: string; vid?: string; pid?: string; instancePaths: string[] }>
  setSelectedKeyboard(path: string): void
  setEventCallback(fn: ((ev: KeyboardEventPayload) => void) | null): void
}

function extractDeviceId(path: string): string {
  const lowerPath = path.toLowerCase();
  const vidMatch = lowerPath.match(/vid_[0-9a-f]{4}&pid_[0-9a-f]{4}/);
  if (vidMatch) return vidMatch[0];
  const parts = lowerPath.split('#');
  if (parts.length > 2) return parts[1];
  return lowerPath;
}

let profileManager: ProfileManager
let configManager: ConfigManager
let updaterManager: UpdaterManager | null = null
let activeProfileId: string | null = null

export function attachUpdaterToWindow(win: BrowserWindow): void {
  updaterManager?.init(win)
}

export function destroyUpdater(): void {
  updaterManager?.destroy()
  updaterManager = null
}

async function ensureDefaults(): Promise<void> {
  if ((await profileManager.get('game-phasmophobia')) !== null) {
    await profileManager.removeLive('game-phasmophobia')
  }
  try {
    await installMissingDefaults(profileManager, stringList('purgedDefaultIds'))
  } catch (err) {
    console.error('[PROFILES] Installing default profiles failed:', err)
  }
  try {
    const res = await runRampMigration(profileManager, configManager, new Set(stringList('modifiedDefaultIds')))
    if (res.failed > 0) console.error(`[PROFILES] Ramp migration: ${res.failed} profile(s) not rewritten; retrying next start`)
  } catch (err) {
    console.error('[PROFILES] Ramp migration failed:', err)
  }
}

function stringList(key: string): string[] {
  const value = configManager.get(key)
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []
}

function pipelineExists(): boolean {
  const status = native.getPipelineStatus()
  return status.running || status.paused
}

/** Drops every reference to a profile that left the live list. */
function forgetProfile(id: string): void {
  if (activeProfileId === id) activeProfileId = null
  if (configManager.get('lastProfileId') === id) configManager.set('lastProfileId', null)
  configManager.set('favoriteProfileIds', withoutId(configManager.get('favoriteProfileIds'), id))
  configManager.set('modifiedDefaultIds', withoutId(configManager.get('modifiedDefaultIds'), id))
}

/** Reloads the native mapping when the edited profile is the one the pipeline is using. */
async function reloadIfActive(id: string): Promise<void> {
  if (activeProfileId === id && pipelineExists()) {
    await loadProfileMapping(id)
  }
}

// Pause key in use by the native hook; F12 until the config is read.
let pauseVk = DEFAULT_PAUSE_VK

/** True while the hook is installed, running or paused. */
export function isPipelineActive(): boolean {
  try {
    return pipelineExists()
  } catch {
    return false
  }
}

// Only the editor's capture mode receives raw key events; nothing else in the UI needs them.
let captureTarget: Electron.WebContents | null = null

// Load the mapping into the addon without touching the active profile.
async function loadProfileMapping(profileId: string): Promise<boolean> {
  const profile = await profileManager.get(profileId)
  if (!profile) return false

  const nativeMapping = profileToNativeMapping(profile)
  native.loadMapping(nativeMapping)
  native.setSuppressedKeys(profileToSuppressedKeys(profile))
  return true
}

function resolveInstancePaths(kbPath: string): string[] {
  try {
    const list = native.enumerateKeyboards()
    const match = list.find(kb => kb.path === kbPath)
    return match?.instancePaths ?? []
  } catch (err) {
    console.error('[HIDHIDE] resolveInstancePaths error:', err)
    return []
  }
}

// The main process follows the pause state itself: the renderer's status polling is throttled while the window is hidden.
let trayWatch: NodeJS.Timeout | null = null

function startTrayWatch(): void {
  if (trayWatch) return
  trayWatch = setInterval(() => {
    try {
      const status = native.getPipelineStatus()
      updateTrayStatus(status.paused ? 'paused' : status.running ? 'running' : 'stopped')
      if (!status.running && !status.paused) stopTrayWatch()
    } catch {
      stopTrayWatch()
    }
  }, 400)
}

function stopTrayWatch(): void {
  if (trayWatch) {
    clearInterval(trayWatch)
    trayWatch = null
  }
}

export function stopPipelineIfRunning(): void {
  stopTrayWatch()
  try {
    const status = native.getPipelineStatus()
    if (status.running || status.paused) {
      native.setEventCallback(null)
      native.stopPipeline()
      stopPolling()
      // Fire-and-forget HidHide cleanup. Failures during stop must not block shutdown.
      try {
        const kbPath = configManager?.get('selectedKeyboardPath') as string | null
        if (kbPath) {
          const instancePaths = resolveInstancePaths(kbPath)
          removeIsolation(process.execPath, instancePaths).catch(err => {
            console.error('[HIDHIDE] removeIsolation during stop failed:', err)
          })
        }
      } catch (err) {
        console.error('[HIDHIDE] stopPipelineIfRunning isolation cleanup error:', err)
      }
    }
  } catch {
    // Called while quitting: a native error must not interrupt shutdown.
  }
}

export async function initProfileManager(): Promise<void> {
  if (!profileManager) profileManager = new ProfileManager()
  await profileManager.init()
}

export async function registerIPCHandlers(): Promise<void> {
  if (!profileManager) {
    profileManager = new ProfileManager()
    await profileManager.init()
  }
  configManager = new ConfigManager()
  // The installation's author id; a missing or malformed one is replaced (a lost config never locks your own profiles).
  if (!isUuidV4(configManager.get('authorId'))) configManager.set('authorId', randomUUID())
  await ensureDefaults()

  pauseVk = effectivePauseKey(configManager.get('hotkeyVk'))
  try {
    native.setHotkey(pauseVk)
  } catch (err) {
    console.error('[PAUSE] Applying the pause key failed:', err)
  }

  const savedKeyboardPath = configManager.get('selectedKeyboardPath') as string | null
  if (savedKeyboardPath) {
    try {
      native.setSelectedKeyboard(savedKeyboardPath)
    } catch (err) {
      console.error('[KEYBOARD] Failed to restore selected keyboard:', err)
    }
  }

  // Stale isolation cleanup: if previous run crashed, the keyboard may still be cloaked.
  // Best-effort uncloak in the background: never throw, never block startup.
  void (async () => {
    try {
      if (savedKeyboardPath && (await isHidHideInstalled())) {
        const instancePaths = configManager.get('selectedKeyboardInstancePaths') as string[] || []
        const pathsToUnhide = instancePaths.length > 0 ? instancePaths : resolveInstancePaths(savedKeyboardPath)
        const res = await removeIsolation(process.execPath, pathsToUnhide)
        if (!res.success) {
          console.warn('[HIDHIDE] Startup zombie cleanup unhide non-fatal:', res.error)
        }
      }
    } catch (err) {
      console.warn('[HIDHIDE] Startup zombie cleanup error (ignored):', err)
    }
  })()

  const savedOverlay = configManager.get('overlayEnabled')
  if (typeof savedOverlay === 'boolean') {
    setOverlayEnabled(savedOverlay)
  }

  ipcMain.handle(IPC_CHANNELS.PIPELINE_START, async (_event, profileId?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const id = profileId ?? activeProfileId ?? (await profileManager.list())[0]?.id
      if (!id) return { success: false, error: 'No profile available' }

      if (!(await loadProfileMapping(id))) return { success: false, error: 'Failed to load profile mapping' }

      // Keyboard isolation via HidHide. Only applied when HidHide is installed
      // and a target keyboard has been persisted. Failures here must block the
      // pipeline so we never leave the host EXE registered without cloaking,
      // or vice-versa.
      const kbPath = configManager.get('selectedKeyboardPath') as string | null
      let kbInstancePaths: string[] = []
      if (kbPath && (await isHidHideInstalled())) {
        kbInstancePaths = resolveInstancePaths(kbPath)
        const iso = await applyIsolation(process.execPath, kbInstancePaths)
        if (!iso.success) {
          return { success: false, error: `HidHide isolation failed: ${iso.error ?? 'unknown error'}` }
        }
      }

      const result = native.startPipeline()

      if (!result) {
        // Roll back isolation if native init failed so we don't leak cloaked state.
        if (kbPath && (await isHidHideInstalled())) {
          removeIsolation(process.execPath, kbInstancePaths).catch(err => {
            console.error('[HIDHIDE] Rollback after native init failure error:', err)
          })
        }
        return { success: false, error: 'Failed to initialize hook' }
      }

      // Set activeProfileId only after the pipeline has started.
      activeProfileId = id
      if (!native.getPipelineStatus().highResTimer) {
        console.warn('[PIPELINE] High-resolution timer unavailable; ramps step at the system tick')
      }

      // Forward native key events to the editor's capture target only.
      native.setEventCallback((ev) => {
        if (captureTarget && !captureTarget.isDestroyed()) {
          captureTarget.send(IPC_CHANNELS.KEYBOARD_EVENT, ev)
        }
      })

      if (isOverlayEnabled()) {
        createOverlayWindow()
      }
      startPolling(() => native.getGamepadState())
      sendOverlayStatus('running')
      updateTrayStatus('running')
      startTrayWatch()

      return { success: true }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.PIPELINE_STOP, async () => {
    native.setEventCallback(null)
    native.stopPipeline()
    stopPolling()
    stopTrayWatch()
    sendOverlayStatus('stopped')
    updateTrayStatus('stopped')

    // Best-effort isolation teardown: a failure is logged and never fails the stop.
    const kbPath = configManager.get('selectedKeyboardPath') as string | null
    if (kbPath && (await isHidHideInstalled())) {
      const instancePaths = resolveInstancePaths(kbPath)
      const res = await removeIsolation(process.execPath, instancePaths).catch(err => ({
        success: false as const,
        error: err instanceof Error ? err.message : String(err)
      }))
      if (!res.success) {
        console.error('[HIDHIDE] removeIsolation on stop failed:', res.error)
      }
    }

    return true
  })

  ipcMain.handle(IPC_CHANNELS.PIPELINE_STATUS, async (): Promise<PipelineState> => {
    const status = native.getPipelineStatus()
    const pipelineStatus = status.paused ? 'paused' : status.running ? 'running' : 'stopped'

    updateTrayStatus(pipelineStatus)

    return {
      status: pipelineStatus,
      activeProfile: activeProfileId,
      controllerConnected: status.controllerConnected,
      paused: status.paused
    }
  })

  // Every profile:* handler checks the sender before its first await (sender-guard.ts).
  ipcMain.handle(IPC_CHANNELS.PROFILE_LIST, async (event) => {
    if (!isTrustedSender(event.senderFrame)) return []
    return await profileManager.list()
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_LOAD, async (event, id: string) => {
    if (!isTrustedSender(event.senderFrame)) return null
    const success = await loadProfileMapping(id)
    if (success) activeProfileId = id
    return success ? await profileManager.get(id) : null
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_GET_ACTIVE, async (event) => {
    if (!isTrustedSender(event.senderFrame)) return null
    if (!activeProfileId) return null
    return await profileManager.get(activeProfileId)
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_GET, async (event, id: string) => {
    if (!isTrustedSender(event.senderFrame)) return null
    return (await profileManager.get(id)) ?? null
  })

  const UNTRUSTED: ProfileActionResult = { success: false, errors: ['Untrusted sender'] }

  const K2P_FILTERS = [{ name: 'Key2Pad', extensions: ['k2p'] }]
  const pendingImport = new PendingImport()
  const myAuthorId = (): string => configManager.get('authorId') as string
  const shareIdClashNow = async (shareId: string | undefined): Promise<ReturnType<typeof shareIdClash>> =>
    shareIdClash(shareId, await profileManager.list(), await profileManager.listDeleted())
  // One file dialog at a time; always lowered in finally.
  let transferDialogOpen = false

  ipcMain.handle(IPC_CHANNELS.PROFILE_IMPORT, async (event): Promise<ProfileTransferResult> => {
    if (!isTrustedSender(event.senderFrame)) return { success: false, reason: 'untrusted' }
    if (transferDialogOpen) return { success: false, reason: 'busy' }
    transferDialogOpen = true
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const options: Electron.OpenDialogOptions = { properties: ['openFile'], filters: K2P_FILTERS }
      const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
      if (picked.canceled || picked.filePaths.length !== 1) return { success: false, reason: 'canceled' }
      const read = await readBounded(picked.filePaths[0], MAX_PROFILE_FILE_BYTES)
      if (!read.ok) return { success: false, reason: read.reason }
      const parsed = readImport(read.buf, (p) => profileManager.validate(p))
      if (!parsed.ok) return { success: false, reason: parsed.reason, errors: parsed.errors }
      const unowned = importRejection(parsed.profile)
      if (unowned) return { success: false, reason: unowned }
      const clash = await shareIdClashNow(parsed.profile.metadata.shareId)
      if (clash) return { success: false, reason: clash }
      const meta = parsed.profile.metadata
      const token = pendingImport.put(parsed.profile, Date.now())
      return {
        success: true,
        token,
        preview: {
          name: meta.name,
          author: meta.author,
          game: meta.game,
          description: meta.description,
          keyCount: assignedKeyCount(parsed.profile),
          foreign: meta.authorId !== myAuthorId()
        }
      }
    } catch {
      // Node's error text includes the path; the renderer only gets the code.
      return { success: false, reason: 'io' }
    } finally {
      transferDialogOpen = false
    }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_IMPORT_CONFIRM, async (event, token: unknown): Promise<ProfileTransferResult> => {
    if (!isTrustedSender(event.senderFrame)) return { success: false, reason: 'untrusted' }
    // Taken before the first await, so a second confirm with the same token finds nothing.
    const fromFile = pendingImport.take(token, Date.now())
    if (!fromFile) return { success: false, reason: 'expired' }
    try {
      const clash = await shareIdClashNow(fromFile.metadata.shareId)
      if (clash) return { success: false, reason: clash }
      const res = await profileManager.save(prepareImport(fromFile, myAuthorId()))
      if (!res.valid || !res.id) return { success: false, reason: 'invalid', errors: res.errors }
      return { success: true, id: res.id }
    } catch {
      return { success: false, reason: 'io' }
    }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_IMPORT_CANCEL, async (event, token: unknown): Promise<boolean> => {
    if (!isTrustedSender(event.senderFrame)) return false
    pendingImport.cancel(token)
    return true
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_EXPORT_CHECK, async (event, id: unknown): Promise<ProfileTransferResult> => {
    if (!isTrustedSender(event.senderFrame)) return { success: false, reason: 'untrusted' }
    const profile = typeof id === 'string' ? await profileManager.get(id) : null
    if (!profile) return { success: false, reason: 'not-found' }
    const rejected = exportRejection(profile, myAuthorId(), isFactoryId(profile.metadata.id))
    if (rejected) return { success: false, reason: rejected }
    const lastName = configManager.get('authorName')
    return { success: true, profileName: profile.metadata.name, authorName: typeof lastName === 'string' ? lastName : '' }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_EXPORT, async (event, id: unknown, authorName: unknown): Promise<ProfileTransferResult> => {
    if (!isTrustedSender(event.senderFrame)) return { success: false, reason: 'untrusted' }
    if (transferDialogOpen) return { success: false, reason: 'busy' }
    const name = cleanAuthorName(authorName)
    if (!name) return { success: false, reason: 'author-name' }
    transferDialogOpen = true
    try {
      const profile = typeof id === 'string' ? await profileManager.get(id) : null
      if (!profile) return { success: false, reason: 'not-found' }
      const rejected = exportRejection(profile, myAuthorId(), isFactoryId(profile.metadata.id))
      if (rejected) return { success: false, reason: rejected }
      const win = BrowserWindow.fromWebContents(event.sender)
      const options: Electron.SaveDialogOptions = {
        defaultPath: join(app.getPath('documents'), exportFileName(profile.metadata.name)),
        filters: K2P_FILTERS
      }
      const picked = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
      if (picked.canceled || !picked.filePath) return { success: false, reason: 'canceled' }
      // Writing inside profiles/ could replace a live profile file.
      if (isInsideDir(profileManager.getProfilesDir(), picked.filePath)) return { success: false, reason: 'io' }
      const stamped = stampForExport(profile, myAuthorId(), name)
      await fsPromises.writeFile(picked.filePath, exportBuffer(stamped.file))
      if (stamped.changed) {
        const saved = await profileManager.saveOwnership(stamped.local)
        if (!saved.valid) return { success: false, reason: 'io' }
      }
      configManager.set('authorName', name)
      return { success: true }
    } catch {
      return { success: false, reason: 'io' }
    } finally {
      transferDialogOpen = false
    }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_FLAGS, async (event): Promise<ProfileFlags | null> => {
    if (!isTrustedSender(event.senderFrame)) return null
    return {
      factoryIds: DEFAULT_PROFILES.map((p) => p.metadata.id),
      modifiedIds: stringList('modifiedDefaultIds'),
      foreignIds: (await profileManager.list()).filter((m) => isForeign(m, myAuthorId())).map((m) => m.id)
    }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_SAVE, async (event, profile: K2PProfile): Promise<ProfileActionResult> => {
    if (!isTrustedSender(event.senderFrame)) return UNTRUSTED
    if (!profile || typeof profile !== 'object' || !profile.metadata) {
      return { success: false, errors: ['Profile must be an object'] }
    }
    const requested = profile.metadata.id
    const stored = typeof requested === 'string' && requested !== '' ? await profileManager.get(requested) : null
    const res = await profileManager.save(mergeForEditor(profile, stored, myAuthorId()))
    if (!res.valid || !res.id) return { success: false, errors: res.errors }
    if (isFactoryId(res.id)) {
      configManager.set('modifiedDefaultIds', withId(configManager.get('modifiedDefaultIds'), res.id))
    }
    await reloadIfActive(res.id)
    return { success: true, id: res.id }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_DELETE, async (event, id: string): Promise<ProfileActionResult> => {
    if (!isTrustedSender(event.senderFrame)) return UNTRUSTED
    if (activeProfileId === id && pipelineExists()) {
      return { success: false, errors: ['Stop Key2Pad before deleting the profile it is using'] }
    }
    if (!(await profileManager.delete(id))) return { success: false, errors: ['Profile not found'] }
    forgetProfile(id)
    return { success: true, id }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_LIST_DELETED, async (event) => {
    if (!isTrustedSender(event.senderFrame)) return []
    return await profileManager.listDeleted()
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_RESTORE, async (event, id: string): Promise<ProfileActionResult> => {
    if (!isTrustedSender(event.senderFrame)) return UNTRUSTED
    if (!(await profileManager.restore(id))) {
      return { success: false, errors: ['Could not restore: the profile is missing or another one uses its id'] }
    }
    return { success: true, id }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_PURGE, async (event, id: string): Promise<ProfileActionResult> => {
    if (!isTrustedSender(event.senderFrame)) return UNTRUSTED
    if (!(await profileManager.purge(id))) return { success: false, errors: ['Profile not found'] }
    if (isFactoryId(id)) {
      configManager.set('purgedDefaultIds', withId(configManager.get('purgedDefaultIds'), id))
    }
    forgetProfile(id)
    return { success: true, id }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_RESET_DEFAULT, async (event, id: string): Promise<ProfileActionResult> => {
    if (!isTrustedSender(event.senderFrame)) return UNTRUSTED
    const original = isFactoryId(id) ? factoryCopy(id) : null
    if (!original || !(await profileManager.isLive(id))) {
      return { success: false, errors: ['Not a factory profile in use'] }
    }
    const res = await profileManager.install(original)
    if (!res.valid) return { success: false, errors: res.errors }
    configManager.set('modifiedDefaultIds', withoutId(configManager.get('modifiedDefaultIds'), id))
    await reloadIfActive(id)
    return { success: true, id }
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_CAPTURE, async (event, on: boolean) => {
    if (!isTrustedSender(event.senderFrame)) return false
    captureTarget = on === true ? event.sender : null
    return true
  })

  ipcMain.handle(IPC_CHANNELS.CONFIG_GET, async (_event, key: string) => {
    return configManager.get(key)
  })

  ipcMain.handle(IPC_CHANNELS.PAUSE_KEY_GET, async (event) => {
    if (!isTrustedSender(event.senderFrame)) return DEFAULT_PAUSE_VK
    return pauseVk
  })

  ipcMain.handle(IPC_CHANNELS.PAUSE_KEY_USAGE, async (event, vk: unknown): Promise<string[]> => {
    if (!isTrustedSender(event.senderFrame) || pauseKeyRejection(vk) !== null) return []
    const names: string[] = []
    for (const meta of await profileManager.list()) {
      const profile = await profileManager.get(meta.id)
      if (profile && profileUsesKey(profile, vk as number)) names.push(meta.name)
    }
    return names
  })

  ipcMain.handle(IPC_CHANNELS.PAUSE_KEY_SET, async (event, vk: unknown): Promise<ProfileActionResult> => {
    if (!isTrustedSender(event.senderFrame)) return { success: false, errors: ['Untrusted sender'] }
    const rejection = pauseKeyRejection(vk)
    if (rejection) return { success: false, errors: [rejection === 'system' ? 'System key' : 'Invalid key code'] }
    // Native first: if the hook refuses the key, the config keeps the one that still works.
    try {
      native.setHotkey(vk as number)
    } catch (err) {
      return { success: false, errors: [err instanceof Error ? err.message : String(err)] }
    }
    pauseVk = vk as number
    configManager.set('hotkeyVk', pauseVk)
    return { success: true }
  })

  ipcMain.handle(IPC_CHANNELS.CONFIG_SET, async (_event, key: string, value: unknown) => {
    if (!ALLOWED_CONFIG_KEYS.includes(key)) {
      throw new Error(`Unauthorized config key: ${key}`)
    }
    configManager.set(key, value)
    return true
  })

  ipcMain.handle(IPC_CHANNELS.OVERLAY_MODE, async () => {
    return getOverlayMode()
  })
  ipcMain.handle(IPC_CHANNELS.OVERLAY_SET_MODE, async (_event, mode: 'pill' | 'gamepad') => {
    setOverlayMode(mode)
    return true
  })
  ipcMain.handle(IPC_CHANNELS.KEYBOARD_LIST, async () => {
    try {
      const list = native.enumerateKeyboards() as Array<{ path: string; name: string; selected?: boolean; vid?: number; pid?: number }>
      const savedPath = configManager.get('selectedKeyboardPath') as string | null

      if (!savedPath) {
        return list
      }

      const savedId = extractDeviceId(savedPath)
      let found = false

      const mappedList = list.map(kb => {
        const isMatch = extractDeviceId(kb.path) === savedId
        if (isMatch) found = true
        return { ...kb, selected: isMatch }
      })

      // Inject ghost keyboard if it's currently disconnected
      if (!found) {
        const savedName = configManager.get('selectedKeyboardName') as string | null
        mappedList.push({
          path: savedPath,
          name: (savedName || 'Saved keyboard') + ' (disconnected)',
          selected: true,
          vid: 0,
          pid: 0
        })
      }

      return mappedList
    } catch {
      return []
    }
  })
  ipcMain.handle(IPC_CHANNELS.KEYBOARD_SELECT, async (_event, path: string | null, name: string | null) => {
    try {
      native.setSelectedKeyboard(path || '')
      configManager.set('selectedKeyboardPath', path)
      configManager.set('selectedKeyboardName', name)
      if (path) {
        const instancePaths = resolveInstancePaths(path)
        configManager.set('selectedKeyboardInstancePaths', instancePaths)
      } else {
        configManager.set('selectedKeyboardInstancePaths', [])
      }
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.OVERLAY_TOGGLE, async () => {
    const newState = toggleOverlayWindow()
    configManager.set('overlayEnabled', newState)
    return newState
  })

  ipcMain.handle(IPC_CHANNELS.LATENCY_STATS, async (): Promise<LatencyStats> => {
    return native.getLatencyStats()
  })

  ipcMain.handle(IPC_CHANNELS.LATENCY_RESET, async () => {
    native.resetLatencyStats()
    return true
  })

  // The driver counts as installed only if its service is running.
  ipcMain.handle(IPC_CHANNELS.DRIVER_STATUS, async (): Promise<DriverStatus> => {
    try {
      const { exec } = require('child_process')
      const { promisify } = require('util')
      const execAsync = promisify(exec)
      const { stdout } = await execAsync('sc query ViGEmBus 2>&1', { encoding: 'utf-8' })
      const output: string = stdout
      // State 4 = RUNNING. Check the numeric state to be locale-independent.
      // "STATE : 4  RUNNING" (EN) or "ESTADO : 4  RUNNING" (ES)
      const running = /:\s*4\s/.test(output)
      // The version is fixed because ViGEmBus is archived at 1.22.0, its final release.
      // The driver will never update, so no registry lookup is needed.
      return { installed: running, version: running ? '1.22.0' : undefined }
    } catch {
      return { installed: false }
    }
  })

  ipcMain.handle(IPC_CHANNELS.DRIVER_BUNDLED, async () => {
    return isDriverBundled()
  })

  ipcMain.handle(IPC_CHANNELS.DRIVER_INSTALL, async () => {
    return installDriver()
  })

  ipcMain.handle(IPC_CHANNELS.HIDHIDE_STATUS, async (): Promise<{ installed: boolean }> => {
    try {
      const installed = await isHidHideInstalled()
      return { installed }
    } catch {
      return { installed: false }
    }
  })

  ipcMain.handle(IPC_CHANNELS.HIDHIDE_INSTALL, async (): Promise<{ success: boolean; error?: string }> => {
    return installHidHide()
  })

  ipcMain.on(IPC_CHANNELS.APP_QUIT, () => {
    app.quit()
  })

  ipcMain.on(IPC_CHANNELS.APP_MINIMIZE_TO_TRAY, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) {
      win.hide()
    }
  })

  ipcMain.handle(IPC_CHANNELS.APP_GET_VERSION, async () => app.getVersion())

  updaterManager = new UpdaterManager(configManager)

  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_STATE, async () => {
    return updaterManager?.getState() ?? null
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, async () => {
    return updaterManager?.checkForUpdates()
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_DOWNLOAD, async () => {
    await updaterManager?.downloadUpdate()
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, async () => {
    updaterManager?.installUpdate()
  })

  // Latest release info from GitHub (tag, name, notes, date, URL).
  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_LATEST_RELEASE, async () => {
    try {
      const res = await fetch(
        'https://api.github.com/repos/alaancuevas/Key2Pad/releases/latest',
        { headers: { Accept: 'application/vnd.github+json' } }
      )
      if (!res.ok) return null
      const data = await res.json() as {
        tag_name: string
        name: string
        body: string
        published_at: string
        html_url: string
      }
      return {
        tagName: data.tag_name,
        name: data.name,
        body: data.body,
        publishedAt: data.published_at,
        htmlUrl: data.html_url
      }
    } catch (err) {
      console.error('[UPDATE] GitHub release fetch failed:', err)
      return null
    }
  })
}
