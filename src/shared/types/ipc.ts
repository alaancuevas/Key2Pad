/**
 * IPC channel definitions: typed channels between main and renderer.
 */

export const IPC_CHANNELS = {
  PIPELINE_START: 'pipeline:start',
  PIPELINE_STOP: 'pipeline:stop',
  PIPELINE_STATUS: 'pipeline:status',

  PROFILE_LIST: 'profile:list',
  PROFILE_LOAD: 'profile:load',
  PROFILE_GET: 'profile:get',
  PROFILE_GET_ACTIVE: 'profile:get-active',
  PROFILE_FLAGS: 'profile:flags',
  PROFILE_SAVE: 'profile:save',
  PROFILE_DELETE: 'profile:delete',
  PROFILE_LIST_DELETED: 'profile:list-deleted',
  PROFILE_RESTORE: 'profile:restore',
  PROFILE_PURGE: 'profile:purge',
  PROFILE_RESET_DEFAULT: 'profile:reset-default',
  PROFILE_CAPTURE: 'profile:capture',
  PROFILE_IMPORT: 'profile:import',
  PROFILE_EXPORT: 'profile:export',
  PROFILE_EXPORT_CHECK: 'profile:export-check',
  PROFILE_IMPORT_CONFIRM: 'profile:import-confirm',
  PROFILE_IMPORT_CANCEL: 'profile:import-cancel',

  PAUSE_KEY_GET: 'settings:get-pause-key',
  PAUSE_KEY_SET: 'settings:set-pause-key',
  PAUSE_KEY_USAGE: 'settings:pause-key-usage',

  CONFIG_GET: 'config:get',
  CONFIG_SET: 'config:set',

  OVERLAY_STATE: 'overlay:state',
  OVERLAY_TOGGLE: 'overlay:toggle',
  OVERLAY_GAMEPAD_STATE: 'overlay:gamepad-state',
  OVERLAY_CONFIG: 'overlay:config',
  OVERLAY_MODE: 'overlay:mode',
  OVERLAY_SET_MODE: 'overlay:set-mode',

  KEYBOARD_LIST:    'keyboard:list',
  KEYBOARD_SELECT:  'keyboard:select',
  KEYBOARD_CHANGED: 'keyboard:changed',
  KEYBOARD_EVENT:   'keyboard:event',

  DRIVER_STATUS: 'driver:status',
  DRIVER_INSTALL: 'driver:install',
  DRIVER_BUNDLED: 'driver:bundled',

  HIDHIDE_STATUS: 'hidhide:status',
  HIDHIDE_INSTALL: 'hidhide:install',

  LATENCY_STATS: 'latency:stats',
  LATENCY_RESET: 'latency:reset',

  APP_QUIT: 'app:quit',
  APP_MINIMIZE_TO_TRAY: 'app:minimize-to-tray',
  APP_CONFIRM_CLOSE: 'app:confirm-close',
  APP_GET_VERSION: 'app:get-version',

  UPDATE_CHECK: 'update:check',
  UPDATE_DOWNLOAD: 'update:download',
  UPDATE_INSTALL: 'update:install',
  UPDATE_GET_STATE: 'update:get-state',
  UPDATE_STATUS: 'update:status',
  UPDATE_GET_LATEST_RELEASE: 'update:get-latest-release'
} as const

export type IPCChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export interface KeyboardDevice {
  /** Group ID of the physical keyboard (Container ID GUID, or a hardware-id token as fallback) */
  path: string
  /** Friendly name (HidD_GetProductString, or a generic fallback name) */
  name: string
  /** USB Vendor ID (hex string without the 0x prefix); optional, HID only */
  vid?: string
  pid?: string
  /** True for the keyboard currently selected as the controller */
  selected: boolean
}

export type PipelineStatus = 'stopped' | 'running' | 'paused' | 'error'

export interface PipelineState {
  status: PipelineStatus
  activeProfile: string | null
  controllerConnected: boolean
  paused: boolean
  error?: string
}

export interface DriverStatus {
  installed: boolean
  version?: string
}

export interface LatencyStats {
  minUs: number
  maxUs: number
  avgUs: number
  p95Us: number
  p99Us: number
  count: number
}

export interface GamepadState {
  buttons: number
  leftTrigger: number
  rightTrigger: number
  leftStickX: number
  leftStickY: number
  rightStickX: number
  rightStickY: number
}

// GitHub release info (subset of the API response)
export interface GitHubRelease {
  tagName: string
  name: string
  body: string
  publishedAt: string
  htmlUrl: string
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

export interface UpdateState {
  phase: UpdatePhase
  currentVersion: string
  newVersion: string | null
  releaseNotes: string | null
  downloadProgress: number | null // 0..100
  error: string | null
  lastCheckAt: string | null // ISO
}

// Field names match what the native addon sends (addon.cpp, PostKeyEventToJs).
export interface KeyboardEventPayload {
  vkCode: number
  scanCode: number
  isDown: boolean
  isExtended: boolean
  timestamp: number
  paused: boolean
  isPauseToggle: boolean
}

export interface ProfileFlags {
  factoryIds: string[]
  modifiedIds: string[]
  foreignIds: string[]
}

export interface ProfileActionResult {
  success: boolean
  id?: string
  errors?: string[]
}

export type ProfileTransferFailure =
  | 'untrusted'
  | 'busy'
  | 'canceled'
  | 'not-found'
  | 'format'
  | 'newer'
  | 'invalid'
  | 'too-large'
  | 'io'
  | 'factory'
  | 'foreign'
  | 'no-author'
  | 'duplicate'
  | 'duplicate-trash'
  | 'expired'
  | 'author-name'

/** What the import confirmation shows. The profile itself stays in the main process until confirmed. */
export interface ImportPreview {
  name: string
  author: string
  game: string
  description: string
  keyCount: number
  foreign: boolean
}

/** Result of importing or exporting a profile file. It never carries a file path. */
export interface ProfileTransferResult {
  success: boolean
  reason?: ProfileTransferFailure
  errors?: string[]
  /** Import: the preview and the token that confirms it. */
  preview?: ImportPreview
  token?: string
  /** Import confirmed: the id of the saved profile. */
  id?: string
  /** Export check: the profile name and the last author name used. */
  profileName?: string
  authorName?: string
}
