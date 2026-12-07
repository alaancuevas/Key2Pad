import type { GamepadButton, K2PProfile } from '../src/shared/types'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { previewState } from '../src/shared/preview-state'
import { highlightSlot, slotPreview, type HighlightInput, type Slot } from '../src/shared/slot-preview'

// The 24 controls with a gamepad output of their own, plus the two level keys (ALL_SLOTS of
// ProfileEditorPage.tsx).
const BUTTONS: GamepadButton[] = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'BACK', 'START', 'LS', 'RS']
const DIRS = ['up', 'down', 'left', 'right'] as const
const SIDES = ['left', 'right'] as const
const SLOTS: Slot[] = [
  ...BUTTONS.map((button): Slot => ({ kind: 'button', button })),
  ...DIRS.map((dir): Slot => ({ kind: 'dpad', dir })),
  ...SIDES.flatMap((side) => DIRS.map((dir): Slot => ({ kind: 'stick', side, dir }))),
  ...SIDES.map((side): Slot => ({ kind: 'trigger', side }))
]
const LEVELS: Slot[] = SIDES.map((side): Slot => ({ kind: 'triggerLevel', side }))
const name = (s: Slot): string => JSON.stringify(s)

const VK = 0x41
const LEVEL_VK = 0x10

// A profile with only this control on VK, every other key cleared, with the given ramp.
function onlySlot(slot: Slot, rampMs: number): K2PProfile {
  const p = structuredClone(DEFAULT_PROFILES[0])
  p.mapping.buttons = []
  for (const dir of DIRS) p.mapping.dpad[dir] = 0
  for (const side of SIDES) {
    for (const dir of DIRS) p.sticks[side][dir] = 0
    p.sticks[side].sensitivity = 1
    p.sticks[side].rampTimeMs = rampMs
    p.triggers[side].vkCode = 0
    p.triggers[side].rampTimeMs = rampMs
  }
  if (slot.kind === 'button') p.mapping.buttons.push({ button: slot.button, vkCode: VK, label: '' })
  if (slot.kind === 'dpad') p.mapping.dpad[slot.dir] = VK
  if (slot.kind === 'stick') p.sticks[slot.side][slot.dir] = VK
  if (slot.kind === 'trigger') p.triggers[slot.side].vkCode = VK
  return p
}

describe('slot preview', () => {
  it('covers the 26 controls of the editor', () => {
    expect([...SLOTS, ...LEVELS]).toHaveLength(26)
  })

  it.each(SLOTS.map((s) => [name(s), s] as const))('%s lights only its own control', (_, slot) => {
    const s = slotPreview(slot)
    const active = [
      s.buttons !== 0,
      s.leftTrigger !== 0,
      s.rightTrigger !== 0,
      s.leftStickX !== 0 || s.leftStickY !== 0,
      s.rightStickX !== 0 || s.rightStickY !== 0
    ].filter(Boolean)
    expect(active).toHaveLength(1)
    // A single bit, a full trigger or a full stick axis.
    if (s.buttons !== 0) expect(s.buttons & (s.buttons - 1)).toBe(0)
    for (const v of [s.leftTrigger, s.rightTrigger]) expect([0, 255]).toContain(v)
    for (const v of [s.leftStickX, s.leftStickY, s.rightStickX, s.rightStickY]) expect([0, 32767, -32767]).toContain(v)
  })

  it('gives every control a different state', () => {
    const states = new Set(SLOTS.map((s) => JSON.stringify(slotPreview(s))))
    expect(states.size).toBe(24)
  })

  // Against the translator of the live test, so the two never drift apart.
  it.each([0, 150, 300])('matches the live test with only that key held (ramp %i ms)', (rampMs) => {
    const wrong = SLOTS.filter((slot) => {
      const live = previewState(onlySlot(slot, rampMs), new Set([VK]))
      return JSON.stringify(live) !== JSON.stringify(slotPreview(slot))
    }).map(name)
    expect(wrong).toEqual([])
  })

  // A trigger shows its cap, and its level key the level, as the live test does with both keys held.
  it.each(SIDES)('shows the %s trigger at its cap and its level key at the level', (side) => {
    const p = onlySlot({ kind: 'trigger', side }, 150)
    p.triggers[side].maxValue = 0.8
    p.triggers[side].level = { vkCode: LEVEL_VK, value: 0.5 }
    const trigger = side === 'left' ? 'leftTrigger' : 'rightTrigger'
    expect(slotPreview({ kind: 'trigger', side }, p)[trigger]).toBe(204)
    expect(slotPreview({ kind: 'triggerLevel', side }, p)[trigger]).toBe(128)
    expect(previewState(p, new Set([VK]))).toEqual(slotPreview({ kind: 'trigger', side }, p))
    expect(previewState(p, new Set([VK, LEVEL_VK]))).toEqual(slotPreview({ kind: 'triggerLevel', side }, p))
  })
})

describe('highlight slot', () => {
  const a: Slot = { kind: 'button', button: 'A' }
  const lt: Slot = { kind: 'trigger', side: 'left' }
  const ltLevel: Slot = { kind: 'triggerLevel', side: 'left' }
  const up: Slot = { kind: 'stick', side: 'left', dir: 'up' }
  const base: HighlightInput = {
    capturing: null,
    conflict: null,
    testing: false,
    hover: null,
    focus: null,
    running: false,
    tab: 'mappings'
  }

  it('shows the live test with nothing pointed', () => {
    expect(highlightSlot(base)).toBeNull()
  })

  it('lights the control being assigned over everything else', () => {
    expect(highlightSlot({ ...base, capturing: lt, testing: true, hover: a })).toEqual(lt)
    expect(highlightSlot({ ...base, conflict: lt, testing: true, hover: a })).toEqual(lt)
  })

  it('lets the live test win over a pointed row while keys are held', () => {
    expect(highlightSlot({ ...base, testing: true, hover: a })).toBeNull()
  })

  it('prefers the row under the mouse to the focused one', () => {
    expect(highlightSlot({ ...base, hover: a, focus: a })).toEqual(a)
    expect(highlightSlot({ ...base, hover: a, focus: up })).toEqual(a)
    expect(highlightSlot({ ...base, tab: 'triggers', hover: lt, focus: ltLevel })).toEqual(lt)
    expect(highlightSlot({ ...base, tab: 'triggers', focus: ltLevel })).toEqual(ltLevel)
  })

  it('ignores a pointed row while the engine runs or on another tab', () => {
    expect(highlightSlot({ ...base, hover: a, running: true })).toBeNull()
    expect(highlightSlot({ ...base, hover: up, tab: 'mappings' })).toBeNull()
    expect(highlightSlot({ ...base, hover: up, tab: 'sticks' })).toEqual(up)
    expect(highlightSlot({ ...base, hover: a, tab: 'details' })).toBeNull()
    expect(highlightSlot({ ...base, hover: lt, tab: 'mappings' })).toBeNull()
    expect(highlightSlot({ ...base, hover: lt, tab: 'triggers' })).toEqual(lt)
  })
})
