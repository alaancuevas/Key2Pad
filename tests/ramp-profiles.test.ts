import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-ramp-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { deserialize, serialize } from '../src/main/services/k2p-format'
import { exportBuffer, normalize, readImport } from '../src/main/services/profile-transfer'
import { profileToNativeMapping } from '../src/main/services/profile-to-native'
import { migrateRampProfile, RAMP_MIGRATION, runRampMigration } from '../src/main/services/ramp-migration'
import type { K2PProfile } from '../src/shared/types'
import { isTunedFactory } from './helpers/tuned-factory'

const RL = 'game-rocket-league'
const FORZA = 'game-forza-h5'
const profilesDir = join(userData, 'profiles')
const trashDir = join(profilesDir, 'trash')

const factory = (id: string): K2PProfile => {
  const p = DEFAULT_PROFILES.find((d) => d.metadata.id === id)
  if (!p) throw new Error(`no factory profile ${id}`)
  return structuredClone(p)
}

/** Rocket League as 2.1 shipped it: 150 ms on both triggers and the old description. */
function rocketLeague21(): K2PProfile {
  const p = factory(RL)
  p.metadata.description = 'Competitive setup. Gas/Brake on W/S with analog ramps. Boost on Shift.'
  p.triggers.left.rampTimeMs = 150
  p.triggers.right.rampTimeMs = 150
  p.metadata.createdAt = '2026-12-03T10:00:00.000Z'
  p.metadata.updatedAt = '2026-12-03T10:00:00.000Z'
  return p
}

function writeProfile(dir: string, p: K2PProfile): string {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${p.metadata.id}.k2p`)
  writeFileSync(file, serialize(p))
  return file
}

const readProfile = (file: string): K2PProfile => deserialize(readFileSync(file))

function memoryConfig(initial: Record<string, unknown> = {}): {
  get(k: string): unknown
  set(k: string, v: unknown): void
  data: Record<string, unknown>
} {
  const data = { ...initial }
  return { data, get: (k) => data[k], set: (k, v) => void (data[k] = v) }
}

beforeEach(() => {
  rmSync(profilesDir, { recursive: true, force: true })
})

describe('stick ramp in the profile', () => {
  const manager = new ProfileManager()

  it('accepts a profile without it, as every profile before 2.2', () => {
    const p = factory('default-generic')
    expect('rampTimeMs' in p.sticks.left).toBe(false)
    expect(manager.validate(p).valid).toBe(true)
  })

  it.each([
    [0, true],
    [150, true],
    [5000, true],
    [5001, false],
    [-1, false],
    [Number.NaN, false]
  ])('accepts %d ms: %s', (ms, valid) => {
    const p = factory('default-generic')
    p.sticks.left.rampTimeMs = ms
    expect(manager.validate(p).valid).toBe(valid)
  })

  it('survives an export and an import', () => {
    const p = factory('default-generic')
    p.sticks.left.rampTimeMs = 300
    p.sticks.right.rampTimeMs = 150
    const res = readImport(exportBuffer(p), (x) => manager.validate(x))
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.profile.sticks.left.rampTimeMs).toBe(300)
      expect(res.profile.sticks.right.rampTimeMs).toBe(150)
    }
  })

  it('stays absent after an import of a 2.1 profile', () => {
    expect('rampTimeMs' in normalize(factory('default-generic')).sticks.left).toBe(false)
  })

  it('reaches the addon with the trigger ramps; missing means 0', () => {
    const p = factory(FORZA)
    p.sticks.right.rampTimeMs = 300
    const m = profileToNativeMapping(p)
    expect([m.leftTriggerRampMs, m.rightTriggerRampMs]).toEqual([200, 200])
    expect([m.leftStick.rampMs, m.rightStick.rampMs]).toEqual([0, 300])
  })
})

describe('factory ramps', () => {
  it('ships Rocket League without a ramp and Forza Horizon 5 with 200 ms', () => {
    expect(factory(RL).triggers.left.rampTimeMs).toBe(0)
    expect(factory(RL).metadata.description).not.toMatch(/ramp/i)
    expect(factory(FORZA).triggers.right.rampTimeMs).toBe(200)
  })

  it('leaves every other factory profile without a ramp', () => {
    const ramped = DEFAULT_PROFILES.filter((p) => !isTunedFactory(p.metadata.id))
      .filter(
        (p) => p.triggers.left.rampTimeMs || p.triggers.right.rampTimeMs || p.sticks.left.rampTimeMs || p.sticks.right.rampTimeMs
      )
      .map((p) => p.metadata.id)
    expect(ramped).toEqual([FORZA])
  })
})

describe('migrateRampProfile', () => {
  it('replaces an unmodified Rocket League with the shipped one, keeping its dates', () => {
    const next = migrateRampProfile(rocketLeague21(), new Set())
    expect(next).not.toBeNull()
    expect(next?.triggers.left.rampTimeMs).toBe(0)
    expect(next?.metadata.description).toBe(factory(RL).metadata.description)
    expect(next?.metadata.createdAt).toBe('2026-12-03T10:00:00.000Z')
    expect(next?.metadata.updatedAt).toBe('2026-12-03T10:00:00.000Z')
  })

  it('only drops the ramp of a modified Rocket League', () => {
    const p = rocketLeague21()
    p.mapping.buttons[0].vkCode = 0x4b
    const next = migrateRampProfile(p, new Set([RL]))
    expect(next?.triggers.right.rampTimeMs).toBe(0)
    expect(next?.mapping.buttons[0].vkCode).toBe(0x4b)
    expect(next?.metadata.description).toBe(p.metadata.description)
  })

  it('leaves Forza, imported copies and other profiles alone', () => {
    const copy = rocketLeague21()
    copy.metadata.id = 'user-6f1c2b9e-1d2a-4c3b-9e8f-0a1b2c3d4e5f'
    expect(migrateRampProfile(factory(FORZA), new Set())).toBeNull()
    expect(migrateRampProfile(copy, new Set())).toBeNull()
    expect(migrateRampProfile(factory('default-generic'), new Set())).toBeNull()
  })
})

describe('ramp migration on disk', () => {
  it('rewrites Rocket League from 2.1 in the profiles folder and in the trash, once', async () => {
    // The same id in both folders cannot happen in the app; here it only shows both folders are read.
    const live = writeProfile(profilesDir, rocketLeague21())
    const trashed = writeProfile(trashDir, rocketLeague21())
    const manager = new ProfileManager()
    await manager.init()
    const config = memoryConfig()

    const first = await runRampMigration(manager, config, new Set())
    expect(first).toEqual({ ran: true, rewritten: 2, failed: 0 })
    expect(config.data.rampMigration).toBe(RAMP_MIGRATION)

    const liveNow = readProfile(live)
    expect(liveNow.triggers.left.rampTimeMs).toBe(0)
    expect(liveNow.metadata.updatedAt).toBe('2026-12-03T10:00:00.000Z')
    expect(readProfile(trashed).triggers.right.rampTimeMs).toBe(0)
    expect(profileToNativeMapping((await manager.get(RL)) as K2PProfile).leftTriggerRampMs).toBe(0)

    const second = await runRampMigration(manager, config, new Set())
    expect(second.ran).toBe(false)
  })

  it('does not touch modifiedDefaultIds and leaves a file that does not load as it is', async () => {
    const broken = rocketLeague21()
    broken.mapping.dpad.up = 0x5b // a key the validator refuses
    const file = writeProfile(profilesDir, broken)
    const before = readFileSync(file)
    const manager = new ProfileManager()
    await manager.init()
    const config = memoryConfig({ modifiedDefaultIds: ['x'] })

    const res = await runRampMigration(manager, config, new Set())
    expect(res).toEqual({ ran: true, rewritten: 0, failed: 0 })
    expect(readFileSync(file).equals(before)).toBe(true)
    expect(config.data.modifiedDefaultIds).toEqual(['x'])
  })

  it('keeps the mark unwritten after a failed write, and retries on the next start', async () => {
    writeProfile(profilesDir, rocketLeague21())
    const manager = new ProfileManager()
    await manager.init()
    const config = memoryConfig()
    const failing = {
      rewriteAll: async (): Promise<{ rewritten: number; failed: number }> => ({ rewritten: 0, failed: 1 })
    }

    const first = await runRampMigration(failing, config, new Set())
    expect(first.failed).toBe(1)
    expect(config.data.rampMigration).toBeUndefined()

    const retry = await runRampMigration(manager, config, new Set())
    expect(retry).toEqual({ ran: true, rewritten: 1, failed: 0 })
    expect(config.data.rampMigration).toBe(RAMP_MIGRATION)
  })

  it('restores a migrated profile from the trash without the old ramp', async () => {
    writeProfile(trashDir, rocketLeague21())
    const manager = new ProfileManager()
    await manager.init()
    await runRampMigration(manager, memoryConfig(), new Set())
    expect(await manager.isInTrash(RL)).toBe(true)
    const restored = readProfile(join(trashDir, `${RL}.k2p`))
    expect(restored.triggers.left.rampTimeMs).toBe(0)
    expect(existsSync(join(profilesDir, `${RL}.k2p`))).toBe(false)
  })
})
