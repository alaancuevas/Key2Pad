import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stickTarget } from '../src/shared/stick-math'
import { previewState } from '../src/shared/preview-state'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'

const rows = readFileSync(join(__dirname, 'fixtures', 'stick-cases.txt'), 'utf-8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split(/\s+/).map(Number))

describe('stickTarget', () => {
  it('reads every case of the shared table', () => {
    expect(rows.length).toBeGreaterThanOrEqual(15)
  })

  it.each(rows)('keys %i%i%i%i at travel %d give (%i, %i)', (up, down, left, right, travel, x, y) => {
    expect(stickTarget(up === 1, down === 1, left === 1, right === 1, travel)).toEqual({ x, y })
  })

  it('keeps a diagonal on the circle', () => {
    const { x, y } = stickTarget(true, false, false, true, 1)
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(32767.5)
  })
})

describe('previewState', () => {
  const generic = structuredClone(DEFAULT_PROFILES[0])

  it('presses the mapped button and moves the stick', () => {
    const a = generic.mapping.buttons.find((b) => b.button === 'A')!.vkCode
    const state = previewState(generic, new Set([a, generic.sticks.left.up, generic.sticks.left.right]))
    expect(state.buttons & 0x1000).toBe(0x1000)
    expect(state.leftStickX).toBe(23170)
    expect(state.leftStickY).toBe(23170)
  })

  it('is neutral with no keys held', () => {
    expect(previewState(generic, new Set())).toEqual({
      buttons: 0,
      leftTrigger: 0,
      rightTrigger: 0,
      leftStickX: 0,
      leftStickY: 0,
      rightStickX: 0,
      rightStickY: 0
    })
  })
})
