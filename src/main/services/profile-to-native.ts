
import type { K2PProfile } from '@shared/types'
import { XUSB_BUTTON, XUSB_DPAD } from '@shared/xusb'
import type { NativeMapping } from './default-mapping'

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
    leftStick: {
      up: profile.sticks.left.up,
      down: profile.sticks.left.down,
      left: profile.sticks.left.left,
      right: profile.sticks.left.right,
      deadzone: profile.sticks.left.deadzone,
      sensitivity: profile.sticks.left.sensitivity
    },
    rightStick: {
      up: profile.sticks.right.up,
      down: profile.sticks.right.down,
      left: profile.sticks.right.left,
      right: profile.sticks.right.right,
      deadzone: profile.sticks.right.deadzone,
      sensitivity: profile.sticks.right.sensitivity
    }
  }
}

export function profileToSuppressedKeys(profile: K2PProfile): number[] {
  const codes: number[] = []

  for (const btn of profile.mapping.buttons) codes.push(btn.vkCode)

  const dpad = profile.mapping.dpad
  codes.push(dpad.up, dpad.down, dpad.left, dpad.right)

  codes.push(profile.triggers.left.vkCode, profile.triggers.right.vkCode)

  const ls = profile.sticks.left
  codes.push(ls.up, ls.down, ls.left, ls.right)
  const rs = profile.sticks.right
  codes.push(rs.up, rs.down, rs.left, rs.right)

  // Drop 0: it marks an unmapped slot, not a key.
  return codes.filter(vk => vk !== 0)
}
