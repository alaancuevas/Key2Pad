import { app, ipcMain, BrowserWindow } from 'electron'
import {
  IPC_CHANNELS,
  type PipelineState,
  type DriverStatus,
  type LatencyStats,
  type KeyboardEventPayload
} from '@shared/types'
import { ProfileManager } from '../services/profile-manager'
import { DEFAULT_PROFILES } from '../services/default-profiles'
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
  getPipelineStatus(): { running: boolean; controllerConnected: boolean; paused: boolean }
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
    await profileManager.delete('game-phasmophobia')
  }

  const existingIds = new Set((await profileManager.list()).map(p => p.id))
  for (const profile of DEFAULT_PROFILES) {
    if (!existingIds.has(profile.metadata.id)) {
      profileManager.save(profile).then(res => {
        if (!res.valid) {
          console.error(`[PROFILES] Default profile ${profile.metadata.id} failed validation:`, res.errors.join(', '))
        }
      }).catch(err => {
        console.error(`[PROFILES] Default profile ${profile.metadata.id} save error:`, err)
      })
    }
  }
}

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

export function stopPipelineIfRunning(): void {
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
  await ensureDefaults()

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

      // Forward async C++ keyboard events to all renderer windows
      native.setEventCallback((ev) => {
        for (const win of BrowserWindow.getAllWindows()) {
          win.webContents.send(IPC_CHANNELS.KEYBOARD_EVENT, ev)
        }
      })

      if (isOverlayEnabled()) {
        createOverlayWindow()
      }
      startPolling(() => native.getGamepadState())
      sendOverlayStatus('running')
      updateTrayStatus('running')

      return { success: true }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.PIPELINE_STOP, async () => {
    native.setEventCallback(null)
    native.stopPipeline()
    stopPolling()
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

  ipcMain.handle(IPC_CHANNELS.PROFILE_LIST, async () => {
    return await profileManager.list()
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_LOAD, async (_event, id: string) => {
    const success = await loadProfileMapping(id)
    if (success) activeProfileId = id
    return success ? await profileManager.get(id) : null
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_GET_ACTIVE, async () => {
    if (!activeProfileId) return null
    return await profileManager.get(activeProfileId)
  })

  ipcMain.handle(IPC_CHANNELS.PROFILE_GET, async (_event, id: string) => {
    return (await profileManager.get(id)) ?? null
  })

  ipcMain.handle(IPC_CHANNELS.CONFIG_GET, async (_event, key: string) => {
    return configManager.get(key)
  })

  const ALLOWED_CONFIG_KEYS = [
    'overlayEnabled', 'overlayMode', 'suppressMappedKeys', 'hotkeyVk', 
    'language', 'updateChecksEnabled', 'mkPromptDismissed',
    'wizardCompleted', 'lastProfileId', 'favoriteProfileIds',
    'eulaAcceptedVersion', 'eulaAcceptedAt', 'getStartedShown',
    'antiCheatWarningDismissed', 'lanModeEnabled'
  ]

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
