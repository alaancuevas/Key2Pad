/**
 * Gamepad state a profile produces for a set of held keys, for the editor's live test.
 * Follows the native translator: digital triggers, sticks from stick-math.
 */

import type { GamepadState, K2PProfile } from './types'
import { XUSB_BUTTON, XUSB_DPAD } from './xusb'
import { stickTarget } from './stick-math'

export function previewState(profile: K2PProfile, held: ReadonlySet<number>): GamepadState {
  const has = (vk: number): boolean => vk !== 0 && held.has(vk)
  let buttons = 0
  for (const b of profile.mapping.buttons) {
    if (has(b.vkCode)) buttons |= XUSB_BUTTON[b.button]
  }
  const dpad = profile.mapping.dpad
  for (const dir of ['up', 'down', 'left', 'right'] as const) {
    if (has(dpad[dir])) buttons |= XUSB_DPAD[dir]
  }
  const ls = profile.sticks.left
  const rs = profile.sticks.right
  const left = stickTarget(has(ls.up), has(ls.down), has(ls.left), has(ls.right), ls.sensitivity)
  const right = stickTarget(has(rs.up), has(rs.down), has(rs.left), has(rs.right), rs.sensitivity)
  return {
    buttons,
    leftTrigger: has(profile.triggers.left.vkCode) ? 255 : 0,
    rightTrigger: has(profile.triggers.right.vkCode) ? 255 : 0,
    leftStickX: left.x,
    leftStickY: left.y,
    rightStickX: right.x,
    rightStickY: right.y
  }
}
