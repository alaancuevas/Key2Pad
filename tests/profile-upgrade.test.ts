import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-upgrade-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { installMissingDefaults } from '../src/main/services/default-sync'
import { serialize } from '../src/main/services/k2p-format'

describe('profiles left by an older version', () => {
  it('keeps a modified factory profile the validator now rejects, byte for byte', async () => {
    const profilesDir = join(userData, 'profiles')
    mkdirSync(profilesDir, { recursive: true })
    const old = structuredClone(DEFAULT_PROFILES.find((p) => p.metadata.id === 'default-generic') ?? DEFAULT_PROFILES[0])
    // Left Windows key on the D-Pad: the 2.0.0 validator accepted it, this one refuses it.
    old.mapping.dpad.up = 0x5b
    const file = join(profilesDir, `${old.metadata.id}.k2p`)
    writeFileSync(file, serialize(old))
    const before = readFileSync(file)

    const manager = new ProfileManager()
    await manager.init()
    expect(await manager.isLive(old.metadata.id)).toBe(false)

    const installed = await installMissingDefaults(manager, [])
    expect(installed).not.toContain(old.metadata.id)
    expect(installed.length).toBe(DEFAULT_PROFILES.length - 1)
    expect(readFileSync(file).equals(before)).toBe(true)
  })
})
