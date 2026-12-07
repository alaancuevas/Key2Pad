
import type { K2PProfile, StickConfig } from '@shared/types'
import { XUSB_BUTTON, XUSB_DPAD } from '@shared/xusb'
import { triggerSettings } from '@shared/trigger-settings'
import type { NativeMapping, NativeStick } from './default-mapping'

function nativeStick(stick: StickConfig): NativeStick {
  return {
    up: stick.up,
    down: stick.down,
    left: stick.left,
    right: stick.right,
    deadzone: stick.deadzone,
    sensitivity: stick.sensitivity,
    rampMs: stick.rampTimeMs ?? 0,
    releaseMs: stick.releaseTimeMs ?? 0
  }
}

export function profileToNativeMapping(profile: K2PProfile): NativeMapping {
  const buttons: Array<{ vk: number; button: number }> = []

  for (const btn of profile.mapping.buttons) {
    const flag = XUSB_BUTTON[btn.button]
    if (flag) {
      buttons.push({ vk: btn.vkCode, button: flag })
    }
  }

  // Skip unmapped D-Pad directions: 0 marks "unmapped" and is not a virtual key.
  const dpad = profile.mapping.dpad
  if (dpad.up) buttons.push({ vk: dpad.up, button: XUSB_DPAD.up })
  if (dpad.down) buttons.push({ vk: dpad.down, button: XUSB_DPAD.down })
  if (dpad.left) buttons.push({ vk: dpad.left, button: XUSB_DPAD.left })
  if (dpad.right) buttons.push({ vk: dpad.right, button: XUSB_DPAD.right })

  return {
    buttons,
    leftTriggerKey: profile.triggers.left.vkCode,
    rightTriggerKey: profile.triggers.right.vkCode,
    leftTriggerRampMs: profile.triggers.left.rampTimeMs,
    rightTriggerRampMs: profile.triggers.right.rampTimeMs,
    leftTriggerSettings: triggerSettings(profile.triggers.left),
    rightTriggerSettings: triggerSettings(profile.triggers.right),
    leftStick: nativeStick(profile.sticks.left),
    rightStick: nativeStick(profile.sticks.right)
  }
}

export function profileToSuppressedKeys(profile: K2PProfile): number[] {
  const codes: number[] = []

  for (const btn of profile.mapping.buttons) codes.push(btn.vkCode)

  const dpad = profile.mapping.dpad
  codes.push(dpad.up, dpad.down, dpad.left, dpad.right)

  codes.push(profile.triggers.left.vkCode, profile.triggers.right.vkCode)
  // Level keys too, for consistency: while the pipeline runs, the hook swallows every key anyway.
  codes.push(profile.triggers.left.level?.vkCode ?? 0, profile.triggers.right.level?.vkCode ?? 0)

  const ls = profile.sticks.left
  codes.push(ls.up, ls.down, ls.left, ls.right)
  const rs = profile.sticks.right
  codes.push(rs.up, rs.down, rs.left, rs.right)

  // Drop 0: it marks an unmapped slot, not a key.
  return codes.filter(vk => vk !== 0)
}
