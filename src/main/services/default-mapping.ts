/**
 * Default keyboard to gamepad mapping.
 *
 * VK codes reference: https://learn.microsoft.com/en-us/windows/win32/inputdev/virtual-key-codes
 * Xbox button flags match XUSB_BUTTON from ViGEm/Common.h
 */

import type { TriggerSettings } from '@shared/trigger-settings'

const VK = {
  W: 0x57,
  A: 0x41,
  S: 0x53,
  D: 0x44,
  I: 0x49,
  J: 0x4a,
  K: 0x4b,
  L: 0x4c,
  Q: 0x51,
  E: 0x45,
  R: 0x52,
  F: 0x46,
  C: 0x43,
  V: 0x56,
  KEY_1: 0x31,
  KEY_2: 0x32,
  KEY_3: 0x33,
  KEY_4: 0x34,
  SPACE: 0x20,
  SHIFT: 0xa0, // Left Shift
  TAB: 0x09,
  ENTER: 0x0d,
  ESCAPE: 0x1b
} as const

// Xbox 360 button flags
const XUSB = {
  DPAD_UP: 0x0001,
  DPAD_DOWN: 0x0002,
  DPAD_LEFT: 0x0004,
  DPAD_RIGHT: 0x0008,
  START: 0x0010,
  BACK: 0x0020,
  LEFT_THUMB: 0x0040,
  RIGHT_THUMB: 0x0080,
  LB: 0x0100,
  RB: 0x0200,
  GUIDE: 0x0400,
  A: 0x1000,
  B: 0x2000,
  X: 0x4000,
  Y: 0x8000
} as const

export interface NativeMapping {
  buttons: Array<{ vk: number; button: number }>
  leftTriggerKey: number
  rightTriggerKey: number
  leftTriggerRampMs: number
  rightTriggerRampMs: number
  // Since 2.2. Absent: the addon releases at once and presses fully, as 2.1 did; the ramp applies.
  leftTriggerSettings?: TriggerSettings
  rightTriggerSettings?: TriggerSettings
  leftStick: NativeStick
  rightStick: NativeStick
}

export interface NativeStick {
  up: number
  down: number
  left: number
  right: number
  deadzone: number
  sensitivity: number
  rampMs: number
  // Since 2.2; the addon releases at once when absent.
  releaseMs?: number
}

export function getDefaultMapping(): NativeMapping {
  return {
    buttons: [
      { vk: VK.SPACE, button: XUSB.A },
      { vk: VK.SHIFT, button: XUSB.B },
      { vk: VK.E, button: XUSB.X },
      { vk: VK.Q, button: XUSB.Y },
      { vk: VK.R, button: XUSB.LB },
      { vk: VK.F, button: XUSB.RB },
      { vk: VK.KEY_1, button: XUSB.DPAD_UP },
      { vk: VK.KEY_2, button: XUSB.DPAD_DOWN },
      { vk: VK.KEY_3, button: XUSB.DPAD_LEFT },
      { vk: VK.KEY_4, button: XUSB.DPAD_RIGHT },
      { vk: VK.ENTER, button: XUSB.START },
      { vk: VK.TAB, button: XUSB.BACK }
    ],

    leftTriggerKey: VK.C,
    rightTriggerKey: VK.V,
    leftTriggerRampMs: 0,
    rightTriggerRampMs: 0,

    leftStick: {
      up: VK.W,
      down: VK.S,
      left: VK.A,
      right: VK.D,
      deadzone: 0.1,
      sensitivity: 1.0,
      rampMs: 0
    },

    rightStick: {
      up: VK.I,
      down: VK.K,
      left: VK.J,
      right: VK.L,
      deadzone: 0.1,
      sensitivity: 1.0,
      rampMs: 0
    }
  }
}
