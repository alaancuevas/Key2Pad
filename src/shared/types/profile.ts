/**
 * Profile types: source of truth for the .k2p profile format.
 */

export interface K2PProfile {
  header: K2PHeader
  metadata: ProfileMetadata
  controller: ControllerConfig
  mapping: KeyMapping
  sticks: SticksConfig
  triggers: TriggersConfig
  overlay: OverlayConfig
  input: InputBehavior
}

export interface K2PHeader {
  magic: 'K2PF'
  schemaVersion: number
  checksum: number
  flags: number
}

export interface ProfileMetadata {
  id: string
  name: string
  description: string
  author: string
  game: string
  genre: ProfileGenre
  tags: string[]
  createdAt: string
  updatedAt: string
  /** Installation that created the profile; empty on factory profiles and on those saved before 2.1. */
  authorId?: string
  /** Same for every export of one profile, so a second import of it is caught. */
  shareId?: string
  /** True when it came from a file another installation exported. */
  imported?: boolean
}

export const PROFILE_GENRES = [
  'fps',
  'racing',
  'platformer',
  'rpg',
  'fighting',
  'sports',
  'general',
  'roguelike'
] as const

export type ProfileGenre = (typeof PROFILE_GENRES)[number]

export const CONTROLLER_TYPES = ['xbox360', 'xboxone', 'ds4', 'dualsense'] as const

export interface ControllerConfig {
  type: (typeof CONTROLLER_TYPES)[number]
  vendorId?: number
  productId?: number
}

export interface KeyMapping {
  buttons: ButtonMapping[]
  dpad: DPadMapping
}

export interface ButtonMapping {
  button: GamepadButton
  vkCode: number
  label: string
}

export const GAMEPAD_BUTTONS = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'LS',
  'RS',
  'START',
  'BACK',
  'GUIDE'
] as const

export type GamepadButton = (typeof GAMEPAD_BUTTONS)[number]

export const STICK_CURVES = ['linear', 'exponential', 'scurve'] as const

export interface DPadMapping {
  up: number
  down: number
  left: number
  right: number
}

export interface SticksConfig {
  left: StickConfig
  right: StickConfig
}

export interface StickConfig {
  up: number
  down: number
  left: number
  right: number
  deadzone: number
  sensitivity: number
  curveType: (typeof STICK_CURVES)[number]
  rampTimeMs?: number // milliseconds to reach full travel; missing (profiles before 2.2) means 0
  releaseTimeMs?: number // milliseconds back to center from the edge; 0 or missing is at once, else 100-5000
}

export interface TriggersConfig {
  left: TriggerConfig
  right: TriggerConfig
}

export interface TriggerConfig {
  vkCode: number
  digital: boolean
  threshold: number
  rampTimeMs: number // milliseconds to reach full press; 0 is instant
  // Optional since 2.2, for driving. Absent: released at once and pressed fully, with no start
  // value or level key, as in 2.1. rampTimeMs applies either way, though 2.1 ignored it.
  releaseTimeMs?: number // milliseconds to go from full press back to 0; 0 is instant
  maxValue?: number // 0.5-1: how far the key presses the trigger
  startValue?: number // 0-0.3: pressing starts here, past the game's dead zone
  level?: TriggerLevel // while this key is held too, the trigger goes to this value instead
}

export interface TriggerLevel {
  vkCode: number
  value: number // 0.2-1, no more than maxValue
}

export interface OverlayConfig {
  theme: string
  opacity: number
  scale: number
  position: { x: number; y: number }
  showLabels: boolean
}

export interface InputBehavior {
  suppressMappedKeys: boolean
  globalDeadzone: number
}
