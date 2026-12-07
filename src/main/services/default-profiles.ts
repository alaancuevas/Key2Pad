/**
 * Default profiles: generic layouts by genre and per-game layouts.
 * VK codes: https://learn.microsoft.com/en-us/windows/win32/inputdev/virtual-key-codes
 */

import type { K2PProfile } from '@shared/types'

const VK = {
  A: 0x41, B: 0x42, C: 0x43, D: 0x44, E: 0x45, F: 0x46, G: 0x47, H: 0x48,
  I: 0x49, J: 0x4a, K: 0x4b, L: 0x4c, M: 0x4d, N: 0x4e, O: 0x4f, P: 0x50,
  Q: 0x51, R: 0x52, S: 0x53, T: 0x54, U: 0x55, V: 0x56, W: 0x57, X: 0x58,
  Y: 0x59, Z: 0x5a,
  KEY_1: 0x31, KEY_2: 0x32, KEY_3: 0x33, KEY_4: 0x34,
  SPACE: 0x20, LSHIFT: 0xa0, LCTRL: 0xa2, TAB: 0x09,
  ENTER: 0x0d, ESCAPE: 0x1b, BACKSPACE: 0x08,
  LBRACKET: 0xDB, RBRACKET: 0xDD,
  UP: 0x26, DOWN: 0x28, LEFT: 0x25, RIGHT: 0x27
} as const

export function makeHeader() {
  return { magic: 'K2PF' as const, schemaVersion: 1, checksum: 0, flags: 0x01 }
}

export function defaultOverlay() {
  return { theme: 'default', opacity: 0.8, scale: 1.0, position: { x: 0.9, y: 0.9 }, showLabels: true }
}

export function defaultInput() {
  return { suppressMappedKeys: true, globalDeadzone: 0.1 }
}

const now = new Date().toISOString()

/**
 * Generic: all-purpose layout (WASD + IJKL).
 */
const generic: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'default-generic',
    name: 'Generic',
    description: 'Standard all-purpose layout. WASD movement, IJKL camera, face buttons on right hand.',
    author: 'Key2Pad',
    game: '',
    genre: 'general',
    tags: ['default', 'all-purpose'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift' },
      { button: 'X', vkCode: VK.E, label: 'E' },
      { button: 'Y', vkCode: VK.Q, label: 'Q' },
      { button: 'LB', vkCode: VK.R, label: 'R' },
      { button: 'RB', vkCode: VK.F, label: 'F' },
      { button: 'START', vkCode: VK.ENTER, label: 'Enter' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.C, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.V, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

/**
 * Platformer: 2D and 3D platformers (Hollow Knight, Celeste).
 */
const platformer: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'default-platformer',
    name: 'Platformer',
    description: 'Optimized for platformers. Space=Jump, Shift=Dash, J=Attack, K=Special.',
    author: 'Key2Pad',
    game: '',
    genre: 'platformer',
    tags: ['default', 'platformer', '2d', '3d'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Jump)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Dash)' },
      { button: 'X', vkCode: VK.J, label: 'J (Attack)' },
      { button: 'Y', vkCode: VK.K, label: 'K (Special)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q' },
      { button: 'RB', vkCode: VK.E, label: 'E' },
      { button: 'START', vkCode: VK.ENTER, label: 'Enter' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' }
    ],
    dpad: { up: VK.UP, down: VK.DOWN, left: VK.LEFT, right: VK.RIGHT }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.KEY_2, left: VK.U, right: VK.H, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.R, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.F, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

/**
 * RPG / Action: action RPGs (Dark Souls, Elden Ring).
 */
const rpgAction: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'default-rpg-action',
    name: 'RPG / Action',
    description: 'Optimized for action RPGs. Space=Dodge/Confirm, E=Interact, R=Heal, Shift=Sprint.',
    author: 'Key2Pad',
    game: '',
    genre: 'rpg',
    tags: ['default', 'rpg', 'action', 'souls-like'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Dodge/Confirm)' },
      { button: 'B', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'X', vkCode: VK.R, label: 'R (Heal/Use)' },
      { button: 'Y', vkCode: VK.F, label: 'F (Switch)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Left hand)' },
      { button: 'RB', vkCode: VK.LCTRL, label: 'Ctrl (Right hand)' },
      { button: 'START', vkCode: VK.ENTER, label: 'Enter' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab (Menu)' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.LSHIFT, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.C, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const racing: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'default-racing',
    name: 'Racing',
    description: 'Optimized for racing. W=Gas(RT), S=Brake(LT), A/D=Steer, Space=Handbrake, Shift=Nitro.',
    author: 'Key2Pad',
    game: '',
    genre: 'racing',
    tags: ['default', 'racing', 'driving'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Handbrake)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Nitro)' },
      { button: 'X', vkCode: VK.E, label: 'E (Look back)' },
      { button: 'Y', vkCode: VK.R, label: 'R (Reset)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Prev)' },
      { button: 'RB', vkCode: VK.F, label: 'F (Next)' },
      { button: 'START', vkCode: VK.ENTER, label: 'Enter' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.T, down: VK.G, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.S, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.W, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

/**
 * Fighting (Street Fighter, Tekken).
 * D-Pad is the primary input; face buttons on the right hand.
 */
const fighting: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'default-fighting',
    name: 'Fighting',
    description: 'Optimized for fighting games. WASD=D-Pad, UIJK=Face buttons, HL=Bumpers.',
    author: 'Key2Pad',
    game: '',
    genre: 'fighting',
    tags: ['default', 'fighting', '2d-fighter'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.J, label: 'J (Light Punch)' },
      { button: 'B', vkCode: VK.K, label: 'K (Light Kick)' },
      { button: 'X', vkCode: VK.U, label: 'U (Heavy Punch)' },
      { button: 'Y', vkCode: VK.I, label: 'I (Heavy Kick)' },
      { button: 'LB', vkCode: VK.H, label: 'H (LP+LK)' },
      { button: 'RB', vkCode: VK.L, label: 'L (HP+HK)' },
      { button: 'START', vkCode: VK.ENTER, label: 'Enter' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' }
    ],
    dpad: { up: VK.W, down: VK.S, left: VK.A, right: VK.D }
  },
  sticks: {
    left: { up: VK.UP, down: VK.DOWN, left: VK.LEFT, right: VK.RIGHT, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.Q, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.E, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const tboi: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'default-tboi',
    name: 'The Binding of Isaac',
    description: 'Optimized for TBOI. WASD=Move, Arrows=Shoot, Space=Item(LT), E=Bomb(LB), Q=Pill(RB), LCtrl=Drop(RT).',
    author: 'Key2Pad',
    game: 'The Binding of Isaac',
    genre: 'roguelike',
    tags: ['default', 'tboi', 'roguelike', 'coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'Y', vkCode: VK.UP, label: 'Up (Shoot)' },
      { button: 'A', vkCode: VK.DOWN, label: 'Down (Shoot)' },
      { button: 'X', vkCode: VK.LEFT, label: 'Left (Shoot)' },
      { button: 'B', vkCode: VK.RIGHT, label: 'Right (Shoot)' },
      { button: 'LB', vkCode: VK.E, label: 'E (Bomb)' },
      { button: 'RB', vkCode: VK.Q, label: 'Q (Pill/Card)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc (Pause)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab (Map)' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.SPACE, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.LCTRL, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const eldenRing: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-elden-ring',
    name: 'Elden Ring (Action RPG)',
    description: 'Specialized layout for Elden Ring & Dark Souls. Dodge on Shift, Camera on IJKL.',
    author: 'Key2Pad',
    game: 'Elden Ring',
    genre: 'rpg',
    tags: ['souls', 'elden-ring', 'action-rpg'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift' },
      { button: 'X', vkCode: VK.R, label: 'R' },
      { button: 'Y', vkCode: VK.F, label: 'F' },
      { button: 'LB', vkCode: VK.Q, label: 'Q' },
      { button: 'RB', vkCode: VK.O, label: 'O (RB)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' },
      { button: 'BACK', vkCode: VK.G, label: 'G' },
      { button: 'RS', vkCode: VK.T, label: 'T (Lock-on)' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_3, left: VK.KEY_2, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.E, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: VK.V, digital: true, threshold: 0.5, rampTimeMs: 0 } // RT on V (strong attack); F is taken by Y.
  },
  overlay: defaultOverlay(),
  input: { suppressMappedKeys: true, globalDeadzone: 0.1 }
}

const rocketLeague: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-rocket-league',
    name: 'Rocket League',
    description: 'Competitive setup. Gas/Brake on W/S. Boost on Shift.',
    author: 'Key2Pad',
    game: 'Rocket League',
    genre: 'racing',
    tags: ['rocket-league', 'racing', 'competitive'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Boost)' },
      { button: 'X', vkCode: VK.LCTRL, label: 'LCtrl (Drift)' },
      { button: 'Y', vkCode: VK.E, label: 'E (Ball Cam)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Roll left)' },
      { button: 'RB', vkCode: VK.F, label: 'F (Roll right)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: VK.R, left: 0, right: 0 }
  },
  sticks: {
    left: { up: 0, down: 0, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: VK.Z, right: VK.C, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.S, digital: false, threshold: 0.1, rampTimeMs: 0 },
    right: { vkCode: VK.W, digital: false, threshold: 0.1, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

/**
 * It Takes Two, played as the Remote Play Together guest.
 */
const itTakesTwo: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-it-takes-two',
    name: 'It Takes Two (Guest)',
    description: 'Perfect for Remote Play Together. Action on E, Jump on Space.',
    author: 'Key2Pad',
    game: 'It Takes Two',
    genre: 'general',
    tags: ['coop', 'it-takes-two', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'X', vkCode: VK.E, label: 'E (Action)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Run)' },
      { button: 'Y', vkCode: VK.Q, label: 'Q (Special)' },
      { button: 'RB', vkCode: VK.F, label: 'F' },
      { button: 'LB', vkCode: VK.LCTRL, label: 'LCtrl (Crouch)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const hollowKnight: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-hollow-knight',
    name: 'Hollow Knight',
    description: 'Jump on Space, Attack on J, Dash on Shift.',
    author: 'Key2Pad',
    game: 'Hollow Knight',
    genre: 'platformer',
    tags: ['metroidvania', 'platformer', 'hollow-knight'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'X', vkCode: VK.J, label: 'J (Attack)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Dash)' },
      { button: 'Y', vkCode: VK.F, label: 'F (Focus)' },
      { button: 'RB', vkCode: VK.E, label: 'E (Quick Cast)' },
      { button: 'LB', vkCode: VK.LCTRL, label: 'LCtrl (C-Dash)' },
      { button: 'LT', vkCode: VK.R, label: 'R (Dream)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const vampireSurvivors: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-vampire-survivors',
    name: 'Vampire Survivors',
    description: 'Simple movement on WASD. Selection on Space.',
    author: 'Key2Pad',
    game: 'Vampire Survivors',
    genre: 'fps',
    tags: ['roguelike', 'casual'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'B', vkCode: VK.Q, label: 'Q (Cancel)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const sf6: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-sf6',
    name: 'Street Fighter 6',
    description: 'WASD for movement, UIO/JKL for attacks.',
    author: 'Key2Pad',
    game: 'Street Fighter 6',
    genre: 'fighting',
    tags: ['fighting', 'fgc', 'sf6'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.U, label: 'U (LP)' },
      { button: 'Y', vkCode: VK.I, label: 'I (MP)' },
      { button: 'RB', vkCode: VK.O, label: 'O (HP)' },
      { button: 'A', vkCode: VK.J, label: 'J (LK)' },
      { button: 'B', vkCode: VK.K, label: 'K (MK)' },
      { button: 'LB', vkCode: VK.L, label: 'L (HK)' },
      { button: 'RT', vkCode: VK.H, label: 'H (DI)' },
      { button: 'LT', vkCode: VK.N, label: 'N (Parry)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.0, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const overcooked2: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-overcooked-2',
    name: 'Overcooked! 2',
    description: 'Perfect for RPT Guest player.',
    author: 'Key2Pad',
    game: 'Overcooked! 2',
    genre: 'general',
    tags: ['coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Grab)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Dash)' },
      { button: 'X', vkCode: VK.E, label: 'E (Throw)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const hades: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-hades',
    name: 'Hades',
    description: 'Attack on J, Special on K, Dash on Space.',
    author: 'Key2Pad',
    game: 'Hades',
    genre: 'fps',
    tags: ['roguelike', 'hades', 'action'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.J, label: 'J (Attack)' },
      { button: 'Y', vkCode: VK.K, label: 'K (Special)' },
      { button: 'B', vkCode: VK.SPACE, label: 'Space (Dash)' },
      { button: 'RB', vkCode: VK.E, label: 'E (Cast)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Call)' },
      { button: 'A', vkCode: VK.F, label: 'F (Interact)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab (Map)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const cuphead: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-cuphead',
    name: 'Cuphead',
    description: 'Player 2 (Guest). Shoot on J, Jump Space, Dash Shift.',
    author: 'Key2Pad',
    game: 'Cuphead',
    genre: 'platformer',
    tags: ['platformer', 'coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'X', vkCode: VK.J, label: 'J (Shoot)' },
      { button: 'Y', vkCode: VK.K, label: 'K (Ex-Shoot)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift (Dash)' },
      { button: 'LB', vkCode: VK.LCTRL, label: 'LCtrl (Lock)' },
      { button: 'RB', vkCode: VK.Q, label: 'Q (Change Wpn)' },
      { button: 'RT', vkCode: VK.F, label: 'F (Super)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const celeste: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-celeste',
    name: 'Celeste',
    description: 'Precision platforming. Dash on X, Jump on Space.',
    author: 'Key2Pad',
    game: 'Celeste',
    genre: 'platformer',
    tags: ['platformer', 'precision'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Jump)' },
      { button: 'B', vkCode: VK.X, label: 'X (Dash)' },
      { button: 'LB', vkCode: VK.Z, label: 'Z (Climb)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const tekken8: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-tekken-8',
    name: 'Tekken 8',
    description: '4-button array on face, macros on shoulders.',
    author: 'Key2Pad',
    game: 'Tekken 8',
    genre: 'fighting',
    tags: ['fighting', 'fgc'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'Y', vkCode: VK.U, label: 'U (LP)' },
      { button: 'RB', vkCode: VK.I, label: 'I (RP)' },
      { button: 'A', vkCode: VK.J, label: 'J (LK)' },
      { button: 'B', vkCode: VK.K, label: 'K (RK)' },
      { button: 'X', vkCode: VK.O, label: 'O (Macro 1+2)' },
      { button: 'LB', vkCode: VK.L, label: 'L (Macro 3+4)' },
      { button: 'LT', vkCode: VK.LSHIFT, label: 'Shift (Heat)' },
      { button: 'RT', vkCode: VK.LCTRL, label: 'LCtrl (Rage)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.0, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const deadCells: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-dead-cells',
    name: 'Dead Cells',
    description: 'Weapons on J/K, Skills on Q/E, Dodge on Shift.',
    author: 'Key2Pad',
    game: 'Dead Cells',
    genre: 'fps',
    tags: ['roguelike', 'action'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'Shift' },
      { button: 'X', vkCode: VK.J, label: 'J' },
      { button: 'Y', vkCode: VK.K, label: 'K' },
      { button: 'LB', vkCode: VK.Q, label: 'Q' },
      { button: 'RB', vkCode: VK.E, label: 'E' },
      { button: 'RT', vkCode: VK.F, label: 'F (Parry)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const bg3: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-bg3',
    name: "Baldur's Gate 3",
    description: 'Controller mode logic. WASD movement, IJKL camera.',
    author: 'Key2Pad',
    game: "Baldur's Gate 3",
    genre: 'rpg',
    tags: ['rpg', 'turn-based'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.E, label: 'E' },
      { button: 'B', vkCode: VK.Q, label: 'Q' },
      { button: 'X', vkCode: VK.SPACE, label: 'Space' },
      { button: 'Y', vkCode: VK.F, label: 'F' },
      { button: 'LB', vkCode: VK.Z, label: 'Z' },
      { button: 'RB', vkCode: VK.X, label: 'X' },
      { button: 'LT', vkCode: VK.C, label: 'C' },
      { button: 'RT', vkCode: VK.R, label: 'R' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const gangBeasts: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-gang-beasts',
    name: 'Gang Beasts',
    description: 'RPT optimal. Q/F for punching/grabbing, S for sit.',
    author: 'Key2Pad',
    game: 'Gang Beasts',
    genre: 'fighting',
    tags: ['fighting', 'coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Jump)' },
      { button: 'B', vkCode: VK.E, label: 'E (Headbutt/Kick)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Left Punch)' },
      { button: 'RB', vkCode: VK.F, label: 'F (Right Punch)' },
      { button: 'LT', vkCode: VK.LCTRL, label: 'LCtrl (Lie down)' },
      { button: 'RT', vkCode: VK.LSHIFT, label: 'LShift (Lift)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const stardew: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-stardew-valley',
    name: 'Stardew Valley',
    description: 'Controller layout for RPT. Interact with E.',
    author: 'Key2Pad',
    game: 'Stardew Valley',
    genre: 'rpg',
    tags: ['coop', 'rpt', 'relax'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.SPACE, label: 'Space (Tool)' },
      { button: 'A', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'Y', vkCode: VK.TAB, label: 'Tab (Inv)' },
      { button: 'B', vkCode: VK.Q, label: 'Q' },
      { button: 'BACK', vkCode: VK.M, label: 'M (Map)' },
      { button: 'LB', vkCode: VK.LBRACKET, label: '[ Toolbar L' },
      { button: 'RB', vkCode: VK.RBRACKET, label: '] Toolbar R' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: VK.LEFT, right: VK.RIGHT }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const tmnt: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-tmnt',
    name: "TMNT: Shredder's Revenge",
    description: 'RPT guest controller emulation.',
    author: 'Key2Pad',
    game: "TMNT: Shredder's Revenge",
    genre: 'fighting',
    tags: ['fighting', 'coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.J, label: 'J (Attack)' },
      { button: 'A', vkCode: VK.K, label: 'K (Jump)' },
      { button: 'Y', vkCode: VK.L, label: 'L (Special)' },
      { button: 'B', vkCode: VK.U, label: 'U (Super)' },
      { button: 'RB', vkCode: VK.P, label: 'P (Taunt)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const spiritfarer: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-spiritfarer',
    name: 'Spiritfarer: Farewell Edition',
    description: 'Default profile for Spiritfarer.',
    author: 'Key2Pad',
    game: 'Spiritfarer',
    genre: 'platformer',
    tags: ['platformer', 'coop', 'story'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'B', vkCode: VK.Q, label: 'Q (Cancel/Back)' },
      { button: 'X', vkCode: VK.R, label: 'R (Special)' },
      { button: 'Y', vkCode: VK.TAB, label: 'Tab (Inventory)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'LShift (Sprint)' },
      { button: 'RB', vkCode: VK.LCTRL, label: 'LCtrl (Crouch)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc (Menu)' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const castleCrashers: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-castle-crashers',
    name: 'Castle Crashers',
    description: 'RPT guest controller emulation.',
    author: 'Key2Pad',
    game: 'Castle Crashers',
    genre: 'fighting',
    tags: ['fighting', 'coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.J, label: 'J (Attack)' },
      { button: 'A', vkCode: VK.K, label: 'K (Jump)' },
      { button: 'B', vkCode: VK.L, label: 'L (Magic)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'Shift (Block)' },
      { button: 'Y', vkCode: VK.U, label: 'U (Proj)' },
      { button: 'RB', vkCode: VK.E, label: 'E (AirDash)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const aWayOut: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-a-way-out',
    name: 'A Way Out',
    description: 'Third-person setup. WASD movement, camera on IJKL.',
    author: 'Key2Pad',
    game: 'A Way Out',
    genre: 'general',
    tags: ['action', 'coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Jump)' },
      { button: 'X', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'B', vkCode: VK.LCTRL, label: 'LCtrl (Crouch)' },
      { button: 'LT', vkCode: VK.Q, label: 'Q (Aim)' },
      { button: 'RT', vkCode: VK.F, label: 'F (Fire)' },
      { button: 'Y', vkCode: VK.R, label: 'R (Reload)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'LShift (Cover)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const mk1: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-mk1',
    name: 'Mortal Kombat 1',
    description: 'WASD Movement. U,I,J,K attacks.',
    author: 'Key2Pad',
    game: 'Mortal Kombat 1',
    genre: 'fighting',
    tags: ['fighting', 'nrs'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.U, label: 'U (FP)' },
      { button: 'Y', vkCode: VK.I, label: 'I (BP)' },
      { button: 'A', vkCode: VK.J, label: 'J (FK)' },
      { button: 'B', vkCode: VK.K, label: 'K (BK)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'LShift (Block)' },
      { button: 'RB', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'LT', vkCode: VK.F, label: 'F (Macro FB)' },
      { button: 'RT', vkCode: VK.G, label: 'G (Macro FB)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: VK.W, down: VK.S, left: VK.A, right: VK.D }
  },
  sticks: {
    left: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.05, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const dbsz: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-dbsz',
    name: 'Dragon Ball Sparking! Zero',
    description: 'Arena fighter 3D mapping.',
    author: 'Key2Pad',
    game: 'Dragon Ball Sparking! Zero',
    genre: 'fighting',
    tags: ['fighting', 'arena'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'X', vkCode: VK.J, label: 'J (Light)' },
      { button: 'Y', vkCode: VK.K, label: 'K (Heavy)' },
      { button: 'A', vkCode: VK.U, label: 'U (Ki)' },
      { button: 'B', vkCode: VK.L, label: 'L (Def)' },
      { button: 'RB', vkCode: VK.F, label: 'F (Super)' },
      { button: 'LB', vkCode: VK.H, label: 'H (Ult)' },
      { button: 'LT', vkCode: VK.LCTRL, label: 'LCtrl (Dash)' },
      { button: 'RT', vkCode: VK.C, label: 'C (Teleport)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const brotato: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-brotato',
    name: 'Brotato',
    description: 'Simple top-down roguelike setting.',
    author: 'Key2Pad',
    game: 'Brotato',
    genre: 'roguelike',
    tags: ['roguelike'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Dash)' },
      { button: 'B', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

/** Buttons checked one by one in the game; tests pin it to the tested file. */
const forzah4: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-forza-h4',
    name: 'Forza Horizon 4',
    description:
      'W and S press in gradually, A/D steer smoothly and ease back to center. Ctrl+W is half throttle, Ctrl+S a 40% brake. Space is the handbrake and R rewinds. With manual gears, E/Q shift; Shift is the clutch in manual with clutch.',
    author: 'Key2Pad',
    game: 'Forza Horizon 4',
    genre: 'racing',
    tags: ['racing'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Handbrake)' },
      { button: 'B', vkCode: VK.E, label: 'E (Shift up)' },
      { button: 'X', vkCode: VK.Q, label: 'Q (Shift down)' },
      { button: 'Y', vkCode: VK.R, label: 'R (Rewind)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'Shift (Clutch)' },
      { button: 'RB', vkCode: VK.C, label: 'C (Camera)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc (Menu)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab (Map)' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: {
      up: 0, down: 0, left: VK.A, right: VK.D,
      deadzone: 0.05, sensitivity: 1.0, curveType: 'linear',
      rampTimeMs: 300, releaseTimeMs: 150
    },
    right: {
      up: VK.UP, down: VK.DOWN, left: VK.LEFT, right: VK.RIGHT,
      deadzone: 0.1, sensitivity: 1.0, curveType: 'linear',
      rampTimeMs: 150, releaseTimeMs: 150
    }
  },
  triggers: {
    left: {
      vkCode: VK.S, digital: false, threshold: 0.05, rampTimeMs: 150,
      releaseTimeMs: 150, maxValue: 0.9, startValue: 0,
      level: { vkCode: VK.LCTRL, value: 0.4 }
    },
    right: {
      vkCode: VK.W, digital: false, threshold: 0.05, rampTimeMs: 300,
      releaseTimeMs: 150, maxValue: 1, startValue: 0,
      level: { vkCode: VK.LCTRL, value: 0.5 }
    }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const forzah5: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-forza-h5',
    name: 'Forza Horizon 5',
    description: 'Analog triggers (200ms) for Gas/Brake.',
    author: 'Key2Pad',
    game: 'Forza Horizon 5',
    genre: 'racing',
    tags: ['racing'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (E-Brake)' },
      { button: 'B', vkCode: VK.LSHIFT, label: 'LShift (Nitro)' },
      { button: 'X', vkCode: VK.E, label: 'E (Look back)' },
      { button: 'Y', vkCode: VK.R, label: 'R (Rewind)' },
      { button: 'RB', vkCode: VK.F, label: 'F (Gear+)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Gear-)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: 0, down: 0, left: VK.A, right: VK.D, deadzone: 0.05, sensitivity: 1.2, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: VK.S, digital: false, threshold: 0.05, rampTimeMs: 200 },
    right: { vkCode: VK.W, digital: false, threshold: 0.05, rampTimeMs: 200 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

/** Tuned in the game itself with the Advanced Gamepad Assist mod; tests pin it to that file. */
const assettoCorsa: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-assetto-corsa',
    name: 'Assetto Corsa',
    description:
      'Sim-style keyboard driving: W and S press in gradually, A/D steer smoothly and ease back to center. Ctrl+W is half throttle, Ctrl+S a 40% brake. E/Q shift gears, Space is the handbrake. Tested with the Advanced Gamepad Assist mod enabled in Content Manager.',
    author: 'Key2Pad',
    game: 'Assetto Corsa',
    genre: 'racing',
    tags: ['racing', 'sim'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'RB', vkCode: VK.E, label: 'E (Gear up)' },
      { button: 'LB', vkCode: VK.Q, label: 'Q (Gear down)' },
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Handbrake)' },
      { button: 'B', vkCode: VK.C, label: 'C (Look back)' },
      { button: 'X', vkCode: VK.R, label: 'R (Reset)' },
      { button: 'Y', vkCode: VK.V, label: 'V (Camera)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc (Menu)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab' }
    ],
    dpad: { up: VK.KEY_1, down: VK.KEY_2, left: VK.KEY_3, right: VK.KEY_4 }
  },
  sticks: {
    left: {
      up: 0, down: 0, left: VK.A, right: VK.D,
      deadzone: 0.05, sensitivity: 1.0, curveType: 'linear',
      rampTimeMs: 300, releaseTimeMs: 150
    },
    right: {
      up: VK.UP, down: VK.DOWN, left: VK.LEFT, right: VK.RIGHT,
      deadzone: 0.1, sensitivity: 1.0, curveType: 'linear',
      rampTimeMs: 150, releaseTimeMs: 150
    }
  },
  triggers: {
    left: {
      vkCode: VK.S, digital: false, threshold: 0.05, rampTimeMs: 150,
      releaseTimeMs: 150, maxValue: 0.9, startValue: 0,
      level: { vkCode: VK.LCTRL, value: 0.4 }
    },
    right: {
      vkCode: VK.W, digital: false, threshold: 0.05, rampTimeMs: 300,
      releaseTimeMs: 150, maxValue: 1, startValue: 0,
      level: { vkCode: VK.LCTRL, value: 0.5 }
    }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const escapeSim: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-escape-sim',
    name: 'Escape Simulator',
    description: 'Co-op setup. WASD movement, camera on IJKL.',
    author: 'Key2Pad',
    game: 'Escape Simulator',
    genre: 'general',
    tags: ['coop', 'rpt'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.E, label: 'E (Interact)' },
      { button: 'B', vkCode: VK.Q, label: 'Q (Drop)' },
      { button: 'Y', vkCode: VK.H, label: 'H (Hint)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'LShift (Run)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: VK.I, down: VK.K, left: VK.J, right: VK.L, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

const beyondTwoSouls: K2PProfile = {
  header: makeHeader(),
  metadata: {
    id: 'game-beyond-two-souls',
    name: 'Beyond: Two Souls',
    description: 'Default profile for Beyond: Two Souls.',
    author: 'Key2Pad',
    game: 'Beyond: Two Souls',
    genre: 'rpg',
    tags: ['story', 'narrative', 'qte'],
    createdAt: now,
    updatedAt: now
  },
  controller: { type: 'xbox360' },
  mapping: {
    buttons: [
      { button: 'A', vkCode: VK.SPACE, label: 'Space (Action/Jump)' },
      { button: 'B', vkCode: VK.KEY_2, label: '2 (Interact 2)' },
      { button: 'X', vkCode: VK.KEY_1, label: '1 (Interact 1)' },
      { button: 'Y', vkCode: VK.KEY_3, label: '3 (Interact 3)' },
      { button: 'LB', vkCode: VK.LSHIFT, label: 'LShift (Sprint/Descend)' },
      { button: 'RB', vkCode: VK.KEY_4, label: '4 (Interact 4)' },
      { button: 'BACK', vkCode: VK.TAB, label: 'Tab (Swap character)' },
      { button: 'START', vkCode: VK.ESCAPE, label: 'Esc (Menu)' }
    ],
    dpad: { up: 0, down: 0, left: 0, right: 0 }
  },
  sticks: {
    left: { up: VK.W, down: VK.S, left: VK.A, right: VK.D, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' },
    right: { up: 0, down: 0, left: 0, right: 0, deadzone: 0.1, sensitivity: 1.0, curveType: 'linear' }
  },
  triggers: {
    left: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 },
    right: { vkCode: 0, digital: true, threshold: 0.5, rampTimeMs: 0 }
  },
  overlay: defaultOverlay(),
  input: defaultInput()
}

export const DEFAULT_PROFILES: K2PProfile[] = [
  generic,
  platformer,
  rpgAction,
  racing,
  fighting,
  tboi,
  eldenRing,
  rocketLeague,
  itTakesTwo,
  hollowKnight,
  vampireSurvivors,
  sf6,
  overcooked2,
  hades,
  cuphead,
  celeste,
  tekken8,
  deadCells,
  bg3,
  gangBeasts,
  stardew,
  tmnt,
  spiritfarer,
  castleCrashers,
  aWayOut,
  mk1,
  dbsz,
  brotato,
  forzah4,
  forzah5,
  assettoCorsa,
  escapeSim,
  beyondTwoSouls,
]


