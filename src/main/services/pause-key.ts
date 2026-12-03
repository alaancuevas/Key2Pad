/**
 * Pause key on the main-process side, kept free of the native addon so it can be tested anywhere.
 */
import type { K2PProfile } from '@shared/types'

// Config keys the renderer may write through config:set. hotkeyVk is not here: it changes only
// through settings:set-pause-key, which validates it.
export const ALLOWED_CONFIG_KEYS: readonly string[] = [
  'overlayEnabled', 'overlayMode', 'suppressMappedKeys',
  'language', 'updateChecksEnabled', 'mkPromptDismissed',
  'wizardCompleted', 'lastProfileId', 'favoriteProfileIds',
  'eulaAcceptedVersion', 'eulaAcceptedAt', 'getStartedShown',
  'antiCheatWarningDismissed', 'lanModeEnabled'
]

/** True when the profile maps this key anywhere. */
export function profileUsesKey(profile: K2PProfile, vk: number): boolean {
  const m = profile.mapping
  if (m.buttons.some((b) => b.vkCode === vk)) return true
  if (Object.values(m.dpad).includes(vk)) return true
  for (const stick of [profile.sticks.left, profile.sticks.right]) {
    if ([stick.up, stick.down, stick.left, stick.right].includes(vk)) return true
  }
  return profile.triggers.left.vkCode === vk || profile.triggers.right.vkCode === vk
}
