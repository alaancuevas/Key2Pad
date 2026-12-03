import type { GamepadButton } from './types'

// XUSB_BUTTON flags matching ViGEm/Common.h
export const XUSB_BUTTON: Record<GamepadButton, number> = {
  A: 0x1000,
  B: 0x2000,
  X: 0x4000,
  Y: 0x8000,
  LB: 0x0100,
  RB: 0x0200,
  START: 0x0010,
  BACK: 0x0020,
  LS: 0x0040,
  RS: 0x0080,
  GUIDE: 0x0400,
  LT: 0, // Triggers are not buttons
  RT: 0
}

export const XUSB_DPAD = {
  up: 0x0001,
  down: 0x0002,
  left: 0x0004,
  right: 0x0008
} as const
