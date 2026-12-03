import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC_CHANNELS,
  type IPCChannel,
  type K2PProfile,
  type ProfileActionResult,
  type ProfileFlags,
  type ProfileMetadata,
  type ProfileTransferResult
} from '@shared/types'

// Composite key (channel + callback): the same callback can be registered on more than one channel.
const listenerMap = new Map<string, (event: Electron.IpcRendererEvent, ...args: unknown[]) => void>()
const listenerKey = (channel: IPCChannel, callback: (...args: unknown[]) => void): string =>
  `${channel}::${(callback as unknown as { __id?: string }).__id ?? assignId(callback)}`
let _id = 0
function assignId(fn: (...args: unknown[]) => void): string {
  const id = String(++_id)
  Object.defineProperty(fn, '__id', { value: id, writable: false, enumerable: false })
  return id
}

const api = {
  startPipeline: (profileId?: string): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.PIPELINE_START, profileId),
  stopPipeline: () => ipcRenderer.invoke(IPC_CHANNELS.PIPELINE_STOP),
  getPipelineStatus: () => ipcRenderer.invoke(IPC_CHANNELS.PIPELINE_STATUS),

  listProfiles: () => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_LIST),
  loadProfile: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_LOAD, id),
  getProfile: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_GET, id),
  getActiveProfile: () => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_GET_ACTIVE),
  getProfileFlags: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_FLAGS) as Promise<ProfileFlags | null>,
  saveProfile: (profile: K2PProfile) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_SAVE, profile) as Promise<ProfileActionResult>,
  deleteProfile: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_DELETE, id) as Promise<ProfileActionResult>,
  listDeletedProfiles: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_LIST_DELETED) as Promise<ProfileMetadata[]>,
  restoreProfile: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_RESTORE, id) as Promise<ProfileActionResult>,
  purgeProfile: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_PURGE, id) as Promise<ProfileActionResult>,
  resetDefaultProfile: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_RESET_DEFAULT, id) as Promise<ProfileActionResult>,
  setKeyCapture: (on: boolean) => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_CAPTURE, on) as Promise<boolean>,
  importProfile: () => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_IMPORT) as Promise<ProfileTransferResult>,
  confirmImport: (token: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_IMPORT_CONFIRM, token) as Promise<ProfileTransferResult>,
  cancelImport: (token: string) => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_IMPORT_CANCEL, token) as Promise<boolean>,
  checkExport: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_EXPORT_CHECK, id) as Promise<ProfileTransferResult>,
  exportProfile: (id: string, authorName: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_EXPORT, id, authorName) as Promise<ProfileTransferResult>,

  getPauseKey: () => ipcRenderer.invoke(IPC_CHANNELS.PAUSE_KEY_GET) as Promise<number>,
  setPauseKey: (vk: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.PAUSE_KEY_SET, vk) as Promise<ProfileActionResult>,
  pauseKeyUsage: (vk: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.PAUSE_KEY_USAGE, vk) as Promise<string[]>,

  getConfig: (key: string) => ipcRenderer.invoke(IPC_CHANNELS.CONFIG_GET, key),
  setConfig: (key: string, value: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONFIG_SET, key, value),

  toggleOverlay: () => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_TOGGLE),
  getOverlayMode: () => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_MODE) as Promise<'pill' | 'gamepad'>,
  setOverlayMode: (mode: 'pill' | 'gamepad') => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_SET_MODE, mode) as Promise<boolean>,

  listKeyboards: () => ipcRenderer.invoke(IPC_CHANNELS.KEYBOARD_LIST) as Promise<import('@shared/types').KeyboardDevice[]>,
  selectKeyboard: (path: string | null, name: string | null) =>
    ipcRenderer.invoke(IPC_CHANNELS.KEYBOARD_SELECT, path, name) as Promise<{ success: boolean }>,

  getDriverStatus: () => ipcRenderer.invoke(IPC_CHANNELS.DRIVER_STATUS),
  isDriverBundled: () => ipcRenderer.invoke(IPC_CHANNELS.DRIVER_BUNDLED),
  installDriver: () => ipcRenderer.invoke(IPC_CHANNELS.DRIVER_INSTALL),

  getHidHideStatus: () =>
    ipcRenderer.invoke(IPC_CHANNELS.HIDHIDE_STATUS) as Promise<{ installed: boolean }>,
  installHidHide: () =>
    ipcRenderer.invoke(IPC_CHANNELS.HIDHIDE_INSTALL) as Promise<{ success: boolean; error?: string }>,

  getLatencyStats: () => ipcRenderer.invoke(IPC_CHANNELS.LATENCY_STATS),
  resetLatencyStats: () => ipcRenderer.invoke(IPC_CHANNELS.LATENCY_RESET),

  quit: () => ipcRenderer.send(IPC_CHANNELS.APP_QUIT),
  minimizeToTray: () => ipcRenderer.send(IPC_CHANNELS.APP_MINIMIZE_TO_TRAY),
  getAppVersion: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_VERSION),

  getUpdateState: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATE),
  checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),
  downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DOWNLOAD),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),
  getLatestRelease: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_LATEST_RELEASE),

  on: (channel: IPCChannel, callback: (...args: unknown[]) => void) => {
    if (!Object.values(IPC_CHANNELS).includes(channel)) {
      throw new Error(`Unauthorized IPC channel: ${channel}`)
    }
    const key = listenerKey(channel, callback)
    // Remove an existing registration first so listeners do not pile up.
    const prev = listenerMap.get(key)
    if (prev) ipcRenderer.removeListener(channel, prev)
    const wrapper = (_event: Electron.IpcRendererEvent, ...args: unknown[]): void => callback(...args)
    listenerMap.set(key, wrapper)
    ipcRenderer.on(channel, wrapper)
  },
  off: (channel: IPCChannel, callback: (...args: unknown[]) => void) => {
    if (!Object.values(IPC_CHANNELS).includes(channel)) {
      throw new Error(`Unauthorized IPC channel: ${channel}`)
    }
    const key = listenerKey(channel, callback)
    const wrapper = listenerMap.get(key)
    if (wrapper) {
      ipcRenderer.removeListener(channel, wrapper)
      listenerMap.delete(key)
    }
  }
}

export type Key2PadAPI = typeof api

contextBridge.exposeInMainWorld('key2pad', api)
