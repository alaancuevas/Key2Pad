/**
 * What the editor's live test lights up for a control of the profile: the control being assigned,
 * or the one under the mouse or the keyboard focus.
 */

import type { GamepadButton, GamepadState, K2PProfile } from './types'
import { XUSB_BUTTON, XUSB_DPAD } from './xusb'
import { stickTarget } from './stick-math'
import { triggerSettings } from './trigger-settings'

export type Dir = 'up' | 'down' | 'left' | 'right'
export type Side = 'left' | 'right'
export type Slot =
  | { kind: 'button'; button: GamepadButton }
  | { kind: 'dpad'; dir: Dir }
  | { kind: 'stick'; side: Side; dir: Dir }
  | { kind: 'trigger'; side: Side }
  | { kind: 'triggerLevel'; side: Side }

export type EditorTab = 'mappings' | 'sticks' | 'triggers' | 'details'

const REST: GamepadState = {
  buttons: 0,
  leftTrigger: 0,
  rightTrigger: 0,
  leftStickX: 0,
  leftStickY: 0,
  rightStickX: 0,
  rightStickY: 0
}

const triggerAt = (side: Side, fraction: number): GamepadState => {
  // Rounded half away from zero like the ramp; the value is never negative.
  const value = Math.round(255 * fraction)
  return side === 'left' ? { ...REST, leftTrigger: value } : { ...REST, rightTrigger: value }
}

/**
 * The gamepad state with only this control pressed: a stick direction pushed all the way, a trigger
 * as far as the profile takes it (its cap, or its level for the level key; full without a profile).
 */
export function slotPreview(slot: Slot, profile?: K2PProfile): GamepadState {
  switch (slot.kind) {
    case 'button':
      return { ...REST, buttons: XUSB_BUTTON[slot.button] }
    case 'dpad':
      return { ...REST, buttons: XUSB_DPAD[slot.dir] }
    case 'trigger':
      return triggerAt(slot.side, profile ? triggerSettings(profile.triggers[slot.side]).maxValue : 1)
    case 'triggerLevel':
      return triggerAt(slot.side, profile ? triggerSettings(profile.triggers[slot.side]).levelValue : 1)
    case 'stick': {
      const v = stickTarget(slot.dir === 'up', slot.dir === 'down', slot.dir === 'left', slot.dir === 'right', 1)
      return slot.side === 'left'
        ? { ...REST, leftStickX: v.x, leftStickY: v.y }
        : { ...REST, rightStickX: v.x, rightStickY: v.y }
    }
  }
}

/** The tab where a control's row lives. */
export function slotTab(slot: Slot): EditorTab {
  if (slot.kind === 'stick') return 'sticks'
  if (slot.kind === 'trigger' || slot.kind === 'triggerLevel') return 'triggers'
  return 'mappings'
}

export interface HighlightInput {
  capturing: Slot | null
  /** The control of an open "key already used" notice. */
  conflict: Slot | null
  /** Live test on with at least one key held: the test wins over a pointed row. */
  testing: boolean
  hover: Slot | null
  focus: Slot | null
  running: boolean
  tab: EditorTab
}

/**
 * Which control the test lights up, or null to show the live test. In this order: the control being
 * assigned; the live test while keys are held; the row under the mouse, else the focused one, if it
 * is on the open tab and the engine is stopped.
 */
export function highlightSlot(input: HighlightInput): Slot | null {
  if (input.capturing) return input.capturing
  if (input.conflict) return input.conflict
  if (input.testing || input.running) return null
  const pointed = input.hover ?? input.focus
  return pointed && slotTab(pointed) === input.tab ? pointed : null
}
