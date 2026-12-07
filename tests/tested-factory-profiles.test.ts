import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-tested-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { readImport } from '../src/main/services/profile-transfer'
import { triggerSettings } from '../src/shared/trigger-settings'
import type { K2PProfile } from '../src/shared/types'
import { TUNED_FACTORY_IDS } from './helpers/tuned-factory'

const FIXTURES = join(__dirname, 'fixtures')
const ICONS = join(__dirname, '..', 'src', 'renderer', 'src', 'utils', 'icons.tsx')

interface TestedProfile {
  id: string
  fixture: string
  sha256: string
  name: string
  game: string
  genre: string
  author: string
  labels: string[]
  steamId: string
}

// Factory profiles tried in the game as imported files. Regenerating a fixture fails its hash check.
const TESTED: TestedProfile[] = [
  {
    id: 'game-assetto-corsa',
    fixture: 'assetto-corsa-tested.k2p',
    sha256: '24655846779120bda6ad33762da282cf1879aa3127eab62c9065aa05fec31087',
    name: 'Assetto Corsa',
    game: 'Assetto Corsa',
    genre: 'racing',
    author: 'Key2Pad',
    labels: ['E (Gear up)', 'Q (Gear down)', 'Space (Handbrake)', 'C (Look back)', 'R (Reset)', 'V (Camera)', 'Esc (Menu)', 'Tab'],
    steamId: '244210'
  },
  {
    id: 'game-forza-h4',
    fixture: 'forza-horizon-4-tested.k2p',
    sha256: '1a7ebc74433933a367d709c015c5c26fe316837e59fe353478f150209020758f',
    name: 'Forza Horizon 4',
    game: 'Forza Horizon 4',
    genre: 'racing',
    author: 'Key2Pad',
    labels: ['Space (Handbrake)', 'E (Shift up)', 'Q (Shift down)', 'R (Rewind)', 'Shift (Clutch)', 'C (Camera)', 'Esc (Menu)', 'Tab (Map)'],
    steamId: '1293830'
  }
]

const manager = new ProfileManager()
const factory = (id: string): K2PProfile | undefined => DEFAULT_PROFILES.find((p) => p.metadata.id === id)

function readTested(fixture: string): K2PProfile {
  const result = readImport(readFileSync(join(FIXTURES, fixture)), (p) => manager.validate(p))
  if (!result.ok) throw new Error(`${fixture} no longer imports: ${JSON.stringify(result)}`)
  return result.profile
}

const TRIGGER_21 = { releaseMs: 0, maxValue: 1, startValue: 0, levelKey: 0, levelValue: 1 }

describe.each(TESTED)('tested factory profile $id', (row) => {
  const shipped = (): K2PProfile => {
    const p = factory(row.id)
    if (!p) throw new Error(`${row.id} is not a factory profile`)
    return p
  }

  it('is a factory profile', () => {
    expect(factory(row.id)).toBeDefined()
  })

  it('is pinned to the file tested in the game', () => {
    expect(createHash('sha256').update(readFileSync(join(FIXTURES, row.fixture))).digest('hex')).toBe(row.sha256)
  })

  it('has the controls of the tested file', () => {
    const p = shipped()
    const t = readTested(row.fixture)
    expect(p.controller).toStrictEqual(t.controller)
    expect(p.mapping.buttons.map(({ button, vkCode }) => ({ button, vkCode }))).toStrictEqual(
      t.mapping.buttons.map(({ button, vkCode }) => ({ button, vkCode }))
    )
    expect(p.mapping.dpad).toStrictEqual(t.mapping.dpad)
    expect(p.sticks).toStrictEqual(t.sticks)
    expect(p.triggers).toStrictEqual(t.triggers)
    expect(p.overlay).toStrictEqual(t.overlay)
    expect(p.input).toStrictEqual(t.input)
  })

  it('carries what the file does not: name, game, author and English labels', () => {
    const p = shipped()
    expect(p.metadata).toMatchObject({ name: row.name, game: row.game, author: row.author, genre: row.genre })
    expect(p.mapping.buttons.map((b) => b.label)).toStrictEqual(row.labels)
    // The game name picks the Steam cover.
    expect(readFileSync(ICONS, 'utf-8')).toContain(`'${row.game}': '${row.steamId}'`)
  })

  it('passes the strict validator', () => {
    expect(manager.validate(shipped()).errors).toEqual([])
  })
})

describe('tested fixtures', () => {
  it('has a table row for every tested file', () => {
    const files = readdirSync(FIXTURES).filter((f) => f.endsWith('-tested.k2p')).sort()
    expect(files).toStrictEqual(TESTED.map((r) => r.fixture).sort())
  })
})

describe('tuned factory list', () => {
  // A listed profile skips three 2.1 checks, so it has to break all three of them.
  it.each(TUNED_FACTORY_IDS.map((id) => [id]))('%s exists and uses every 2.2 driving setting', (id) => {
    const p = factory(id)
    expect(p).toBeDefined()
    const { sticks, triggers } = p as K2PProfile
    const ramped = [triggers.left, triggers.right, sticks.left, sticks.right].some((x) => (x.rampTimeMs ?? 0) > 0)
    const released = [sticks.left, sticks.right].some((s) => (s.releaseTimeMs ?? 0) > 0)
    const tunedTrigger = [triggers.left, triggers.right].some((t) => JSON.stringify(triggerSettings(t)) !== JSON.stringify(TRIGGER_21))
    expect({ ramped, released, tunedTrigger }).toEqual({ ramped: true, released: true, tunedTrigger: true })
  })
})
