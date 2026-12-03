import {
  DEFAULT_PAUSE_VK,
  PAUSE_KEY_ALLOWED,
  effectivePauseKey,
  isRiskyPauseKey,
  pauseKeyRejection
} from '../src/shared/pause-key'
import { ALLOWED_CONFIG_KEYS, profileUsesKey } from '../src/main/services/pause-key'
import { keyRejection } from '../src/shared/keys'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import type { K2PProfile } from '../src/shared/types'

const clone = (p: K2PProfile): K2PProfile => JSON.parse(JSON.stringify(p))

describe('pause key', () => {
  it('accepts F12, letters, sided modifiers and the keypad', () => {
    for (const vk of [0x7b, 0x50, 0xa0, 0xa5, 0x60, 0x20, 0x14]) expect(pauseKeyRejection(vk)).toBeNull()
  })

  it('rejects keys the keyboard hook never delivers', () => {
    // Generic Shift/Ctrl/Alt, mouse buttons, IME process key, packet key, unassigned codes.
    for (const vk of [0x10, 0x11, 0x12, 0x01, 0x02, 0x04, 0xe5, 0xe7, 0x0a, 0xff, 0]) {
      expect(pauseKeyRejection(vk)).toBe('invalid')
    }
  })

  it('rejects system keys', () => {
    for (const vk of [0x5b, 0x5c, 0x2c, 0x91, 0x13]) expect(pauseKeyRejection(vk)).toBe('system')
    for (const vk of [0x5b, 0x2c]) expect(PAUSE_KEY_ALLOWED.has(vk)).toBe(false)
  })

  it('rejects values that are not integer key codes', () => {
    for (const v of [Number.NaN, 65.5, '123', '0x7b', null, undefined, {}]) {
      expect(pauseKeyRejection(v)).toBe('invalid')
    }
  })

  it('falls back to F12 when the stored key is invalid', () => {
    expect(effectivePauseKey(0x50)).toBe(0x50)
    for (const v of [0x10, 'abc', undefined, 0x5b, -1]) expect(effectivePauseKey(v)).toBe(DEFAULT_PAUSE_VK)
    expect(DEFAULT_PAUSE_VK).toBe(0x7b)
  })

  it('warns for keys a game or the system also uses', () => {
    for (const vk of [0x20, 0x41, 0x31, 0x1b, 0x0d, 0x09, 0x14, 0x90, 0xa0, 0xa2]) expect(isRiskyPauseKey(vk)).toBe(true)
    for (const vk of [0x7b, 0x2d, 0x24, 0x6b]) expect(isRiskyPauseKey(vk)).toBe(false)
  })

  it('keeps hotkeyVk out of the keys the renderer may write', () => {
    expect(ALLOWED_CONFIG_KEYS).not.toContain('hotkeyVk')
    expect(ALLOWED_CONFIG_KEYS).toContain('language')
  })

  it('finds a key in buttons, D-Pad, sticks and triggers', () => {
    const p = clone(DEFAULT_PROFILES[0])
    const vk = p.mapping.buttons[0].vkCode
    expect(profileUsesKey(p, vk)).toBe(true)
    expect(profileUsesKey(p, 0x87)).toBe(false)
    p.triggers.right.vkCode = 0x87
    expect(profileUsesKey(p, 0x87)).toBe(true)
    p.triggers.right.vkCode = 0
    p.sticks.right.left = 0x87
    expect(profileUsesKey(p, 0x87)).toBe(true)
  })

  it('the editor refuses the pause key in use, not a fixed F12', () => {
    expect(keyRejection(0x7b)).toBe('pause')
    expect(keyRejection(0x7b, 0x50)).toBeNull()
    expect(keyRejection(0x50, 0x50)).toBe('pause')
  })
})
