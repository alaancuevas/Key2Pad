/**
 * Which keys can pause Key2Pad. Shared by the main process (validation, startup) and the
 * renderer (capture, warnings), so neither depends on the native addon.
 */
import { BLOCKED_VK_CODES, PAUSE_HOTKEY_VK } from './keys'

export const DEFAULT_PAUSE_VK = PAUSE_HOTKEY_VK

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

// Only keys the low-level keyboard hook delivers. Generic Shift/Ctrl/Alt (0x10-0x12), mouse
// buttons, IME process keys and unassigned codes never reach it, so they could never unpause.
export const PAUSE_KEY_ALLOWED: ReadonlySet<number> = new Set([
  0x08, // Backspace
  0x09, // Tab
  0x0d, // Enter
  0x14, // Caps Lock
  0x1b, // Esc
  ...range(0x20, 0x28), // Space, Page Up/Down, End, Home, arrows
  0x2d, // Insert
  0x2e, // Delete
  ...range(0x30, 0x39), // digits
  ...range(0x41, 0x5a), // letters
  ...range(0x60, 0x6f), // numeric keypad
  ...range(0x70, 0x87), // F1-F24
  0x90, // Num Lock
  ...range(0xa0, 0xa5), // left and right Shift, Ctrl, Alt
  ...range(0xba, 0xc0), // OEM punctuation
  ...range(0xdb, 0xdf), // OEM brackets and quotes
  0xe2 // OEM 102 (< > on ISO keyboards)
].filter((vk) => !BLOCKED_VK_CODES.has(vk)))

/** Why a value cannot be the pause key, or null when it can. */
export function pauseKeyRejection(value: unknown): 'invalid' | 'system' | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return 'invalid'
  if (BLOCKED_VK_CODES.has(value)) return 'system'
  if (!PAUSE_KEY_ALLOWED.has(value)) return 'invalid'
  return null
}

/** The key that actually pauses: the stored one when valid, F12 otherwise. */
export function effectivePauseKey(stored: unknown): number {
  return pauseKeyRejection(stored) === null ? (stored as number) : DEFAULT_PAUSE_VK
}

// Keys a game commonly uses or that change state: the pause key always reaches the game too.
const RISKY: ReadonlySet<number> = new Set([
  0x09, 0x0d, 0x14, 0x1b, 0x20, 0x90, // Tab, Enter, Caps Lock, Esc, Space, Num Lock
  ...range(0x30, 0x39),
  ...range(0x41, 0x5a),
  ...range(0xa0, 0xa5) // LCtrl also fires with AltGr on Spanish and Latin American layouts
])

/** True when pausing with this key will also do something in the game or the system. */
export function isRiskyPauseKey(vk: number): boolean {
  return RISKY.has(vk)
}
