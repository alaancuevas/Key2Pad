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
    expect(manager.validate(p).errors.join(' ')).toMatch(/Duplicate key/)
  })

  it('rejects a system key on a button', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[0].vkCode = 0x5b
    expect(manager.validate(p).errors.join(' ')).toMatch(/System key/)
  })

  it('rejects a key code out of range', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[0].vkCode = 0x1ff
    expect(manager.validate(p).errors.join(' ')).toMatch(/Invalid key code/)
  })

  it('rejects a system key on the D-Pad', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.dpad.up = 0x5b
    expect(manager.validate(p).errors.join(' ')).toMatch(/System key/)
  })

  it('rejects a system key on a trigger', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.triggers.left.vkCode = 0x2c
    expect(manager.validate(p).errors.join(' ')).toMatch(/System key/)
  })

  it('accepts F12: the pause key can change, and the hook consumes it before the translator', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[0].vkCode = 0x7b
    expect(manager.validate(p).errors).toEqual([])
  })

  it('rejects a key code that is not an integer', () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.mapping.buttons[0].vkCode = Number.NaN
    expect(manager.validate(p).errors.join(' ')).toMatch(/Invalid key code/)
    const q = clone(DEFAULT_PROFILES[0])
    q.sticks.left.up = 65.5
    expect(manager.validate(q).errors.join(' ')).toMatch(/Invalid key code/)
  })

  it('rejects a name that is not text', () => {
    const p = clone(DEFAULT_PROFILES[0]) as unknown as { metadata: { name: unknown } }
    p.metadata.name = ['Generic']
    expect(manager.validate(p as unknown as K2PProfile).valid).toBe(false)
  })

  it('rejects an unknown genre and too many tags', () => {
    const p = clone(DEFAULT_PROFILES[0])
    ;(p.metadata as { genre: string }).genre = 'puzzle'
    expect(manager.validate(p).errors.join(' ')).toMatch(/genre/)
    const q = clone(DEFAULT_PROFILES[0])
    q.metadata.tags = Array.from({ length: 11 }, (_, i) => `t${i}`)
    expect(manager.validate(q).errors.join(' ')).toMatch(/Tags/)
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
    expect((await manager.install(p)).valid).toBe(true)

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
