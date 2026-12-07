/**
 * Gamepad state a profile produces for a set of held keys, for the editor's live test.
 * Follows the native translator: buttons at once, sticks ramping and turning as in stick-ramp,
 * and triggers ramping as in ramp-math.
 */

import type { GamepadState, K2PProfile } from './types'
import { XUSB_BUTTON, XUSB_DPAD } from './xusb'
import { newRampAxis, rampEmit, rampSetTarget, rampStep, triggerTarget, type RampAxis } from './ramp-math'
import { triggerSettings, triggerShape } from './trigger-settings'
import {
  newStickRamp,
  stickRampEmit,
  stickRampSetKeys,
  stickRampStep,
  type StickRamp
} from './stick-ramp'

// Every entry exposes ramping, which the editor's animation loop reads.
export interface PreviewRamps {
  leftStick: StickRamp
  rightStick: StickRamp
  leftTrigger: RampAxis
  rightTrigger: RampAxis
}

export function newPreviewRamps(): PreviewRamps {
  return {
    leftStick: newStickRamp(),
    rightStick: newStickRamp(),
    leftTrigger: newRampAxis(),
    rightTrigger: newRampAxis()
  }
}

const isHeld = (held: ReadonlySet<number>, vk: number): boolean => vk !== 0 && held.has(vk)

/** Aims the ramps at what the held keys ask for at nowMs; an unchanged target is left alone. */
export function previewSetTargets(
  ramps: PreviewRamps,
  profile: K2PProfile,
  held: ReadonlySet<number>,
  nowMs: number
): void {
  const has = (vk: number): boolean => isHeld(held, vk)
  const ls = profile.sticks.left
  const rs = profile.sticks.right
  stickRampSetKeys(
    ramps.leftStick,
    has(ls.up),
    has(ls.down),
    has(ls.left),
    has(ls.right),
    ls.sensitivity,
    ls.rampTimeMs ?? 0,
    nowMs,
    ls.releaseTimeMs ?? 0
  )
  stickRampSetKeys(
    ramps.rightStick,
    has(rs.up),
    has(rs.down),
    has(rs.left),
    has(rs.right),
    rs.sensitivity,
    rs.rampTimeMs ?? 0,
    nowMs,
    rs.releaseTimeMs ?? 0
  )
  const lt = profile.triggers.left
  const rt = profile.triggers.right
  for (const [axis, t] of [
    [ramps.leftTrigger, lt],
    [ramps.rightTrigger, rt]
  ] as const) {
    const s = triggerSettings(t)
    const target = triggerTarget(has(t.vkCode), s.levelKey !== 0 && has(s.levelKey), s.maxValue, s.levelValue)
    rampSetTarget(axis, target, t.rampTimeMs, nowMs, triggerShape(s))
  }
}

/** Advances every ramp to nowMs; returns whether any is still running. */
export function previewStep(ramps: PreviewRamps, nowMs: number): boolean {
  let running = stickRampStep(ramps.leftStick, nowMs)
  running = stickRampStep(ramps.rightStick, nowMs) || running
  running = rampStep(ramps.leftTrigger, nowMs) || running
  running = rampStep(ramps.rightTrigger, nowMs) || running
  return running
}

export function previewEmit(ramps: PreviewRamps, profile: K2PProfile, held: ReadonlySet<number>): GamepadState {
  const has = (vk: number): boolean => isHeld(held, vk)
  let buttons = 0
  for (const b of profile.mapping.buttons) {
    if (has(b.vkCode)) buttons |= XUSB_BUTTON[b.button]
  }
  const dpad = profile.mapping.dpad
  for (const dir of ['up', 'down', 'left', 'right'] as const) {
    if (has(dpad[dir])) buttons |= XUSB_DPAD[dir]
  }
  const left = stickRampEmit(ramps.leftStick)
  const right = stickRampEmit(ramps.rightStick)
  return {
    buttons,
    leftTrigger: rampEmit(ramps.leftTrigger),
    rightTrigger: rampEmit(ramps.rightTrigger),
    leftStickX: left.x,
    leftStickY: left.y,
    rightStickX: right.x,
    rightStickY: right.y
  }
}

/** The state once every ramp has finished: what the held keys ask for. */
export function previewState(profile: K2PProfile, held: ReadonlySet<number>): GamepadState {
  const ramps = newPreviewRamps()
  previewSetTargets(ramps, profile, held, 0)
  previewStep(ramps, Number.POSITIVE_INFINITY)
  return previewEmit(ramps, profile, held)
}
