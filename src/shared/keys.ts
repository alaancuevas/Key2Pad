/**
 * Virtual-key helpers shared by the validator and the editor.
 * VK codes: https://learn.microsoft.com/en-us/windows/win32/inputdev/virtual-key-codes
 */

// System keys that a profile must not map.
export const BLOCKED_VK_CODES: ReadonlySet<number> = new Set([
  0x5b, // Left Win
  0x5c, // Right Win
  0x2c, // Print Screen
  0x91, // Scroll Lock
  0x13 // Pause/Break
])

// Default pause key. The pause key can be changed in Settings; see pause-key.ts.
export const PAUSE_HOTKEY_VK = 0x7b

const NAMES: Record<number, string> = {
  0x08: 'Backspace',
  0x09: 'Tab',
  0x0d: 'Enter',
  0x10: 'Shift',
  0x11: 'Ctrl',
  0x12: 'Alt',
  0x14: 'Caps Lock',
  0x1b: 'Esc',
  0x20: 'Space',
  0x21: 'Page Up',
  0x22: 'Page Down',
  0x23: 'End',
  0x24: 'Home',
  0x25: 'Left',
  0x26: 'Up',
  0x27: 'Right',
  0x28: 'Down',
  0x2d: 'Insert',
  0x2e: 'Delete',
  0x6a: 'Num *',
  0x6b: 'Num +',
  0x6d: 'Num -',
  0x6e: 'Num .',
  0x6f: 'Num /',
  0x90: 'Num Lock',
  0xa0: 'LShift',
  0xa1: 'RShift',
  0xa2: 'LCtrl',
  0xa3: 'RCtrl',
  0xa4: 'LAlt',
  0xa5: 'RAlt',
  0xba: ';',
  0xbb: '=',
  0xbc: ',',
  0xbd: '-',
  0xbe: '.',
  0xbf: '/',
  0xc0: '`',
  0xdb: '[',
  0xdc: '\\',
  0xdd: ']',
  0xde: "'",
  0xe2: '<'
}

/** Short name for a key. OEM keys show the US layout symbol; the real character depends on the keyboard. */
export function vkToLabel(vk: number): string {
  if (!vk) return '-'
  // VK codes for letters and digits equal their ASCII codes.
  if ((vk >= 0x30 && vk <= 0x39) || (vk >= 0x41 && vk <= 0x5a)) return String.fromCharCode(vk)
  if (vk >= 0x60 && vk <= 0x69) return `Num ${vk - 0x60}`
  if (vk >= 0x70 && vk <= 0x87) return `F${vk - 0x6f}`
  return NAMES[vk] ?? `VK 0x${vk.toString(16).toUpperCase()}`
}

/** Why a key cannot be assigned, or null when it can. pauseVk is the pause key in use. */
export function keyRejection(vk: number, pauseVk: number = PAUSE_HOTKEY_VK): 'pause' | 'system' | 'invalid' | null {
  if (!Number.isInteger(vk) || vk < 0x01 || vk > 0xfe) return 'invalid'
  if (vk === pauseVk) return 'pause'
  if (BLOCKED_VK_CODES.has(vk)) return 'system'
  return null
}

// KeyboardEvent.location values
const LOCATION_LEFT = 1
const LOCATION_RIGHT = 2

/**
 * VK code for a browser key event when the native hook is not running. On Windows, Chromium's
 * keyCode is the VK code; Shift, Ctrl and Alt come back generic, so location picks the side.
 */
export function vkFromBrowserKey(keyCode: number, location: number): number {
  const sided: Record<number, [number, number]> = {
    0x10: [0xa0, 0xa1],
    0x11: [0xa2, 0xa3],
    0x12: [0xa4, 0xa5]
  }
  const pair = sided[keyCode]
  if (pair) {
    if (location === LOCATION_RIGHT) return pair[1]
    if (location === LOCATION_LEFT) return pair[0]
  }
  return keyCode
}
