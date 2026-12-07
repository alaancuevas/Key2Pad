import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-test-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { normalize } from '../src/main/services/profile-transfer'
import { profileToNativeMapping } from '../src/main/services/profile-to-native'
import { newPreviewRamps, previewEmit, previewSetTargets, previewStep } from '../src/shared/preview-state'
import type { K2PProfile } from '../src/shared/types'
import { isTunedFactory } from './helpers/tuned-factory'

const clone = (p: K2PProfile): K2PProfile => JSON.parse(JSON.stringify(p))
const manager = new ProfileManager()

describe('stick release time', () => {
  it('is absent in every factory profile but the tuned ones, which sends 0 to the addon', () => {
    for (const p of DEFAULT_PROFILES.filter((d) => !isTunedFactory(d.metadata.id))) {
      expect(p.sticks.left.releaseTimeMs).toBeUndefined()
      expect(profileToNativeMapping(p).leftStick.releaseMs).toBe(0)
    }
  })

  it.each([
    [0, true],
    [100, true],
    [300, true],
    [5000, true],
    [50, false],
    [5001, false],
    [-1, false]
  ])('validates %i ms as %s', (ms, ok) => {
    const p = clone(DEFAULT_PROFILES[0])
    p.sticks.left.releaseTimeMs = ms
    expect(manager.validate(p).valid).toBe(ok)
  })

  it('keeps the field through export and import, and leaves it out when absent', () => {
    const p = clone(DEFAULT_PROFILES[0])
    expect(normalize(p).sticks.left).not.toHaveProperty('releaseTimeMs')
    p.sticks.left.releaseTimeMs = 150
    expect(normalize(p).sticks.left.releaseTimeMs).toBe(150)
    expect(profileToNativeMapping(p).leftStick.releaseMs).toBe(150)
  })

  it('brings the live test back to center over the release time', () => {
    const p = clone(DEFAULT_PROFILES[0])
    const up = p.sticks.left.up
    p.sticks.left.sensitivity = 1
    p.sticks.left.rampTimeMs = 0
    p.sticks.left.releaseTimeMs = 150
    const ramps = newPreviewRamps()
    previewSetTargets(ramps, p, new Set([up]), 0)
    expect(previewEmit(ramps, p, new Set([up])).leftStickY).toBe(32767)
    previewSetTargets(ramps, p, new Set(), 100)
    previewStep(ramps, 175)
    expect(previewEmit(ramps, p, new Set()).leftStickY).toBe(16384)
    previewStep(ramps, 250)
    expect(previewEmit(ramps, p, new Set()).leftStickY).toBe(0)
  })
})
