import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-test-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import type { K2PProfile } from '../src/shared/types'

const clone = (p: K2PProfile): K2PProfile => JSON.parse(JSON.stringify(p))
const manager = new ProfileManager()

describe('profile validation', () => {
  it('accepts every factory profile', () => {
    for (const profile of DEFAULT_PROFILES) {
      const result = manager.validate(profile)
      expect({ id: profile.metadata.id, errors: result.errors }).toEqual({
        id: profile.metadata.id,
        errors: []
      })
    }
  })

  it('requires a name', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.metadata.name = ''
    expect(manager.validate(p).valid).toBe(false)
  })

  it('rejects a name longer than 64 characters', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.metadata.name = 'x'.repeat(65)
    expect(manager.validate(p).valid).toBe(false)
  })

  it('rejects the same key on two buttons', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[1].vkCode = p.mapping.buttons[0].vkCode
    expect(manager.validate(p).errors.join(' ')).toMatch(/Duplicate VK code/)
  })

  it('rejects a system key on a button', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[0].vkCode = 0x5b
    expect(manager.validate(p).errors.join(' ')).toMatch(/System key/)
  })

  it('rejects a key code out of range', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[0].vkCode = 0x1ff
    expect(manager.validate(p).errors.join(' ')).toMatch(/Invalid VK code/)
  })

  it('rejects a stick sensitivity out of range', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.sticks.left.sensitivity = 9
    expect(manager.validate(p).errors.join(' ')).toMatch(/sensitivity/)
  })
})

describe('profile storage', () => {
  it('saves a profile and loads it back from disk', async () => {
    await manager.init()
    const p = clone(DEFAULT_PROFILES[0])
    p.metadata.id = 'test-roundtrip'
    expect((await manager.save(p)).valid).toBe(true)

    const fresh = new ProfileManager()
    await fresh.init()
    expect((await fresh.get('test-roundtrip'))?.metadata.name).toBe(p.metadata.name)
  })

  it('refuses an id that could leave the profiles folder', async () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.metadata.id = '../escape'
    expect((await manager.save(p)).valid).toBe(false)
    expect(await manager.delete('../escape')).toBe(false)
  })
})
