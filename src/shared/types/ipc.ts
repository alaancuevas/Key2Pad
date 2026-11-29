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

export interface KeyboardEventPayload {
  vkCode: number
  scanCode: number
  isDown: boolean
  isExtended: boolean
  timestamp: number
  pausedState: boolean
  isPauseToggle: boolean
}
