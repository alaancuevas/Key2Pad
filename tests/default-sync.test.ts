import { installMissingDefaults, isFactoryId, factoryCopy, withId, withoutId } from '../src/main/services/default-sync'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import type { K2PProfile } from '../src/shared/types'

function fakeStore(live: string[], trash: string[], unreadable: string[] = []) {
  const liveSet = new Set(live)
  const files = new Set([...live, ...unreadable])
  const installed: K2PProfile[] = []
  return {
    installed,
    isLive: async (id: string) => liveSet.has(id),
    hasFile: async (id: string) => files.has(id),
    trashIds: async () => new Set(trash),
    install: async (p: K2PProfile) => {
      installed.push(p)
      liveSet.add(p.metadata.id)
      return { valid: true, errors: [] }
    }
  }
}

const [first, second, third] = DEFAULT_PROFILES.map((p) => p.metadata.id)

describe('installMissingDefaults', () => {
  it('installs every factory profile on a clean folder', async () => {
    const store = fakeStore([], [])
    const ids = await installMissingDefaults(store, [])
    expect(ids).toHaveLength(DEFAULT_PROFILES.length)
  })

  it('skips factory profiles that are in the trash or purged', async () => {
    const store = fakeStore([], [first])
    const ids = await installMissingDefaults(store, [second])
    expect(ids).not.toContain(first)
    expect(ids).not.toContain(second)
    expect(ids).toContain(third)
  })

  it('never rewrites a profile that already exists, even if it differs from the shipped one', async () => {
    const store = fakeStore([first], [])
    await installMissingDefaults(store, [])
    expect(store.installed.map((p) => p.metadata.id)).not.toContain(first)
  })

  it('keeps a factory profile file it could not load, such as one an older version accepted', async () => {
    const store = fakeStore([], [], [first])
    const ids = await installMissingDefaults(store, [])
    expect(ids).not.toContain(first)
    expect(ids).toContain(second)
  })

  it('installs copies, not the shipped constants', async () => {
    const store = fakeStore([], [])
    await installMissingDefaults(store, [])
    expect(store.installed[0]).not.toBe(DEFAULT_PROFILES[0])
    store.installed[0].metadata.name = 'changed'
    expect(DEFAULT_PROFILES[0].metadata.name).not.toBe('changed')
  })
})

describe('factory helpers', () => {
  it('tells factory profiles apart by membership, not by prefix', () => {
    expect(isFactoryId(first)).toBe(true)
    expect(isFactoryId('game-not-shipped')).toBe(false)
    expect(isFactoryId('default-made-up')).toBe(false)
  })

  it('returns a fresh copy of a factory profile', () => {
    const copy = factoryCopy(first)
    expect(copy).toEqual(DEFAULT_PROFILES[0])
    expect(copy).not.toBe(DEFAULT_PROFILES[0])
    expect(factoryCopy('nope')).toBeNull()
  })

  it('keeps id lists clean', () => {
    expect(withId(['a', 'b'], 'a')).toEqual(['b', 'a'])
    expect(withoutId(['a', 3, 'b'], 'a')).toEqual(['b'])
    expect(withoutId('not a list', 'a')).toEqual([])
  })
})
