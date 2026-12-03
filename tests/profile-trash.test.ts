import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-trash-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import type { K2PProfile } from '../src/shared/types'

const clone = (p: K2PProfile): K2PProfile => structuredClone(p)
const profilesDir = join(userData, 'profiles')

describe('profile ids decided by the main process', () => {
  const manager = new ProfileManager()

  beforeAll(() => manager.init())

  it('gives a new profile a user id', async () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.metadata.id = ''
    const res = await manager.save(p)
    expect(res.valid).toBe(true)
    expect(res.id).toMatch(/^user-[0-9a-f-]{36}$/)
  })

  it('refuses to save under an id that is not live', async () => {
    const p = clone(DEFAULT_PROFILES[0])
    p.metadata.id = 'user-made-up'
    expect((await manager.save(p)).valid).toBe(false)
  })
})

describe('trash', () => {
  const manager = new ProfileManager()
  let id = ''

  beforeAll(async () => {
    await manager.init()
    const p = clone(DEFAULT_PROFILES[1])
    p.metadata.id = ''
    p.metadata.name = 'Mine'
    id = (await manager.save(p)).id as string
  })

  it('moves a deleted profile to the trash with its changes', async () => {
    expect(await manager.delete(id)).toBe(true)
    expect(await manager.isLive(id)).toBe(false)
    expect(existsSync(join(profilesDir, 'trash', `${id}.k2p`))).toBe(true)
    expect((await manager.listDeleted()).map((m) => [m.id, m.name])).toContainEqual([id, 'Mine'])
  })

  it('refuses to save over a trashed id', async () => {
    const p = clone(DEFAULT_PROFILES[1])
    p.metadata.id = id
    expect((await manager.save(p)).valid).toBe(false)
  })

  it('does not load the trash at startup', async () => {
    const fresh = new ProfileManager()
    await fresh.init()
    expect(await fresh.isLive(id)).toBe(false)
  })

  it('restores a trashed profile', async () => {
    expect(await manager.restore(id)).toBe(true)
    expect((await manager.get(id))?.metadata.name).toBe('Mine')
    expect(await manager.isInTrash(id)).toBe(false)
  })

  it('refuses to restore over a live profile', async () => {
    expect(await manager.delete(id)).toBe(true)
    const p = clone(DEFAULT_PROFILES[1])
    p.metadata.id = id
    expect((await manager.install(p)).valid).toBe(true)
    expect(await manager.restore(id)).toBe(false)
    expect(await manager.isInTrash(id)).toBe(true)
  })

  it('purges a trashed profile for good', async () => {
    expect(await manager.purge(id)).toBe(true)
    expect(await manager.isInTrash(id)).toBe(false)
    expect(await manager.purge(id)).toBe(false)
  })

  it('refuses ids that could leave the folder', async () => {
    for (const bad of ['../x', 'a/b', 'a\\b', '']) {
      expect(await manager.delete(bad)).toBe(false)
      expect(await manager.restore(bad)).toBe(false)
      expect(await manager.purge(bad)).toBe(false)
    }
  })
})
