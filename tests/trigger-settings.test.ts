import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-test-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { normalize } from '../src/main/services/profile-transfer'
import { profileToNativeMapping, profileToSuppressedKeys } from '../src/main/services/profile-to-native'
import { newPreviewRamps, previewEmit, previewSetTargets, previewStep } from '../src/shared/preview-state'
import { triggerSettings } from '../src/shared/trigger-settings'
import type { K2PProfile } from '../src/shared/types'
import { isTunedFactory } from './helpers/tuned-factory'

const clone = (p: K2PProfile): K2PProfile => JSON.parse(JSON.stringify(p))
const manager = new ProfileManager()
const TRIGGER_KEY = 0x60 // Numpad 0, free in the first factory profile
const LEVEL_KEY = 0x61 // Numpad 1

// A copy of the first factory profile with RT on Numpad 0 and Numpad 1 free for the level key.
function driving(): K2PProfile {
  const p = clone(DEFAULT_PROFILES[0])
  const taken = (vk: number): boolean =>
    p.mapping.buttons.some((b) => b.vkCode === vk) ||
    Object.values(p.mapping.dpad).includes(vk) ||
    (['left', 'right'] as const).some((s) => [p.sticks[s].up, p.sticks[s].down, p.sticks[s].left, p.sticks[s].right].includes(vk)) ||
    p.triggers.left.vkCode === vk
  expect(taken(TRIGGER_KEY) || taken(LEVEL_KEY)).toBe(false)
  p.triggers.right.vkCode = TRIGGER_KEY
  p.triggers.right.rampTimeMs = 150
  return p
}

// The live test's right trigger every 20 ms while keys go down and up at the given times.
function liveRt(p: K2PProfile, events: Array<[number, number[]]>, untilMs: number): number[] {
  const ramps = newPreviewRamps()
  const out: number[] = []
  let held = new Set<number>()
  let next = 0
  for (let t = 0; t <= untilMs; t += 4) {
    while (next < events.length && events[next][0] <= t) {
      held = new Set(events[next][1])
      previewSetTargets(ramps, p, held, events[next][0])
      next++
    }
    previewStep(ramps, t)
    if (t % 20 === 0) out.push(previewEmit(ramps, p, held).rightTrigger)
  }
  return out
}

describe('trigger driving settings', () => {
  it('keeps every factory profile but the tuned ones on the 2.1 trigger settings', () => {
    for (const p of DEFAULT_PROFILES.filter((d) => !isTunedFactory(d.metadata.id))) {
      for (const side of ['left', 'right'] as const) {
        expect(triggerSettings(p.triggers[side])).toEqual({ releaseMs: 0, maxValue: 1, startValue: 0, levelKey: 0, levelValue: 1 })
      }
    }
  })

  it('gives a profile without the new fields the same native mapping as before, plus default settings', () => {
    const p = DEFAULT_PROFILES[0]
    const m = profileToNativeMapping(p)
    expect(m.leftTriggerKey).toBe(p.triggers.left.vkCode)
    expect(m.rightTriggerRampMs).toBe(p.triggers.right.rampTimeMs)
    expect(m.leftTriggerSettings).toEqual({ releaseMs: 0, maxValue: 1, startValue: 0, levelKey: 0, levelValue: 1 })
    expect(profileToSuppressedKeys(p)).not.toContain(0)
  })

  it('passes the settings to the addon and suppresses the level key', () => {
    const p = driving()
    p.triggers.right.releaseTimeMs = 150
    p.triggers.right.maxValue = 0.8
    p.triggers.right.startValue = 0.1
    p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.5 }
    expect(profileToNativeMapping(p).rightTriggerSettings).toEqual({
      releaseMs: 150,
      maxValue: 0.8,
      startValue: 0.1,
      levelKey: LEVEL_KEY,
      levelValue: 0.5
    })
    expect(profileToSuppressedKeys(p)).toContain(LEVEL_KEY)
  })

  it('keeps the new fields through export and import, and leaves them out when absent', () => {
    const p = driving()
    expect(normalize(p).triggers.right).not.toHaveProperty('releaseTimeMs')
    expect(normalize(p).triggers.right).not.toHaveProperty('level')
    p.triggers.right.releaseTimeMs = 300
    p.triggers.right.maxValue = 0.9
    p.triggers.right.startValue = 0.05
    p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.5 }
    const t = normalize(p).triggers.right
    expect(t).toMatchObject({ releaseTimeMs: 300, maxValue: 0.9, startValue: 0.05, level: { vkCode: LEVEL_KEY, value: 0.5 } })
  })

  describe('validation', () => {
    const valid = (change: (p: K2PProfile) => void): boolean => {
      const p = driving()
      change(p)
      return manager.validate(p).valid
    }

    it('accepts the settings in range, and one level key shared by both triggers', () => {
      expect(
        valid((p) => {
          p.triggers.right.releaseTimeMs = 5000
          p.triggers.right.maxValue = 0.5
          p.triggers.right.startValue = 0.3
          p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.4 }
          p.triggers.left.level = { vkCode: LEVEL_KEY, value: 1 }
        })
      ).toBe(true)
    })

    it.each([
      ['release over 5000 ms', (p: K2PProfile) => (p.triggers.right.releaseTimeMs = 5001)],
      ['cap under 50 %', (p: K2PProfile) => (p.triggers.right.maxValue = 0.45)],
      ['start over 30 %', (p: K2PProfile) => (p.triggers.right.startValue = 0.35)],
      ['level under 20 %', (p: K2PProfile) => (p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.1 })],
      ['level over the cap', (p: K2PProfile) => {
        p.triggers.right.maxValue = 0.8
        p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.9 }
      }],
      ['start at the level', (p: K2PProfile) => {
        p.triggers.right.startValue = 0.3
        p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.3 }
      }],
      ['level key used by a button', (p: K2PProfile) => (p.triggers.right.level = { vkCode: p.mapping.buttons[0].vkCode, value: 0.5 })],
      ['level key 0', (p: K2PProfile) => (p.triggers.right.level = { vkCode: 0, value: 0.5 })],
      ['cap not a number', (p: K2PProfile) => ((p.triggers.right as unknown as Record<string, unknown>).maxValue = 'x')]
    ])('rejects %s', (_, change) => {
      expect(valid(change)).toBe(false)
    })
  })

  describe('live test', () => {
    it('releases at once by default, as in 2.1', () => {
      const out = liveRt(driving(), [[0, [TRIGGER_KEY]], [200, []]], 240)
      expect(out).toEqual([0, 34, 68, 102, 136, 170, 204, 238, 255, 255, 0, 0, 0])
    })

    it('goes back down in 150 ms with a smooth release', () => {
      const p = driving()
      p.triggers.right.releaseTimeMs = 150
      const out = liveRt(p, [[0, [TRIGGER_KEY]], [200, []]], 360)
      expect(out.slice(10)).toEqual([255, 221, 187, 153, 119, 85, 51, 17, 0])
    })

    it('stops at the cap and goes to the level while the level key is held too', () => {
      const p = driving()
      p.triggers.right.releaseTimeMs = 150
      p.triggers.right.maxValue = 0.8
      p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.5 }
      const out = liveRt(p, [[0, [TRIGGER_KEY]], [200, [TRIGGER_KEY, LEVEL_KEY]], [320, [TRIGGER_KEY]]], 400)
      expect(out[8]).toBe(204)
      expect(out[16]).toBe(128)
      expect(out[20]).toBe(204)
    })

    it('does nothing with the level key alone', () => {
      const p = driving()
      p.triggers.right.level = { vkCode: LEVEL_KEY, value: 0.5 }
      expect(liveRt(p, [[0, [LEVEL_KEY]]], 200).every((v) => v === 0)).toBe(true)
    })
  })
})
