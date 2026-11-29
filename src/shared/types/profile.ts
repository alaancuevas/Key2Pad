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
}

export type ProfileGenre =
  | 'fps'
  | 'racing'
  | 'platformer'
  | 'rpg'
  | 'fighting'
  | 'sports'
  | 'general'
  | 'roguelike'

export interface ControllerConfig {
  type: 'xbox360' | 'xboxone' | 'ds4' | 'dualsense'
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

export type GamepadButton =
  | 'A'
  | 'B'
  | 'X'
  | 'Y'
  | 'LB'
  | 'RB'
  | 'LT'
  | 'RT'
  | 'LS'
  | 'RS'
  | 'START'
  | 'BACK'
  | 'GUIDE'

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
  curveType: 'linear' | 'exponential' | 'scurve'
}

export interface TriggersConfig {
  left: TriggerConfig
  right: TriggerConfig
}

export interface TriggerConfig {
  vkCode: number
  digital: boolean
  threshold: number
  rampTimeMs: number // milliseconds; stored in the profile, the native translator does not ramp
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
