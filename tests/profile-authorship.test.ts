import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'k2p-authorship-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import { exportBuffer, readImport } from '../src/main/services/profile-transfer'
import { ALLOWED_CONFIG_KEYS } from '../src/main/services/pause-key'
import {
  IMPORT_TOKEN_TTL_MS,
  PendingImport,
  assignedKeyCount,
  cleanAuthorName,
  exportRejection,
  importRejection,
  isForeign,
  mergeForEditor,
  prepareImport,
  shareIdClash,
  stampForExport
} from '../src/main/services/authorship'
import type { K2PProfile } from '../src/shared/types'

const ME = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const OTHER = '22222222-2222-4222-8222-222222222222'
const SHARE = '33333333-3333-4333-8333-333333333333'

const manager = new ProfileManager()
const validate = (p: K2PProfile): { valid: boolean; errors: string[] } => manager.validate(p)
const base = (): K2PProfile => structuredClone(DEFAULT_PROFILES[1])

/** A live foreign profile as an import leaves it on disk. */
function foreignOnDisk(): K2PProfile {
  const p = base()
  p.metadata = { ...p.metadata, id: 'user-foreign', name: 'Theirs', author: 'Someone', authorId: OTHER, shareId: SHARE, imported: true }
  return p
}

beforeAll(() => manager.init())

describe('who owns a profile', () => {
  it('counts as foreign only when imported from another installation', () => {
    expect(isForeign({ authorId: OTHER, imported: true }, ME)).toBe(true)
    expect(isForeign({ authorId: ME, imported: true }, ME)).toBe(false)
    // A lost config gives a new id; profiles made here were never imported, so they stay yours.
    expect(isForeign({ authorId: OTHER, imported: false }, ME)).toBe(false)
    expect(isForeign({ authorId: undefined, imported: undefined }, ME)).toBe(false)
  })

  it('accepts only lowercase v4 ids and a boolean imported flag', () => {
    const p = base()
    p.metadata.authorId = ME.toUpperCase()
    expect(validate(p).valid).toBe(false)
    p.metadata.authorId = ME
    p.metadata.shareId = 'not-a-uuid'
    expect(validate(p).valid).toBe(false)
    p.metadata.shareId = SHARE
    ;(p.metadata as unknown as Record<string, unknown>).imported = 'yes'
    expect(validate(p).valid).toBe(false)
    p.metadata.imported = true
    expect(validate(p).valid).toBe(true)
  })

  it('keeps authorId and authorName out of the keys the renderer may set', () => {
    expect(ALLOWED_CONFIG_KEYS).not.toContain('authorId')
    expect(ALLOWED_CONFIG_KEYS).not.toContain('authorName')
  })
})

describe('editor writes', () => {
  it('keeps the name and details of a foreign profile but saves its controls', () => {
    const disk = foreignOnDisk()
    const sent = structuredClone(disk)
    sent.metadata = { ...sent.metadata, name: 'Mine now', description: 'x', author: 'Me', game: 'g', tags: ['a'], authorId: ME, shareId: '', imported: false }
    sent.mapping.buttons[0].vkCode = 0x51
    const merged = mergeForEditor(sent, disk, ME)
    expect(merged.metadata).toMatchObject({
      name: 'Theirs',
      author: 'Someone',
      description: disk.metadata.description,
      tags: disk.metadata.tags,
      authorId: OTHER,
      shareId: SHARE,
      imported: true
    })
    expect(merged.mapping.buttons[0].vkCode).toBe(0x51)
  })

  it('lets you rename your own profile but keeps its ownership from disk', () => {
    const disk = base()
    disk.metadata = { ...disk.metadata, id: 'user-own', authorId: ME, shareId: SHARE, imported: false }
    const sent = structuredClone(disk)
    sent.metadata = { ...sent.metadata, name: 'Renamed', authorId: OTHER, shareId: '', imported: true }
    expect(mergeForEditor(sent, disk, ME).metadata).toMatchObject({ name: 'Renamed', authorId: ME, shareId: SHARE, imported: false })
  })

  it('stamps a new profile as yours whatever the renderer sends', () => {
    const sent = base()
    sent.metadata = { ...sent.metadata, id: '', authorId: OTHER, shareId: SHARE, imported: true }
    expect(mergeForEditor(sent, null, ME).metadata).toMatchObject({ authorId: ME, shareId: '', imported: false })
  })
})

describe('export', () => {
  it('refuses foreign and factory profiles', () => {
    expect(exportRejection(foreignOnDisk(), ME, false)).toBe('foreign')
    expect(exportRejection(base(), ME, true)).toBe('factory')
    expect(exportRejection(base(), ME, false)).toBeNull()
  })

  it('gives an old profile your id and a share id it keeps for later exports', () => {
    const old = base()
    old.metadata.id = 'user-old'
    const first = stampForExport(old, ME, 'Alan', () => SHARE)
    expect(first.changed).toBe(true)
    expect(first.local.metadata).toMatchObject({ authorId: ME, shareId: SHARE, imported: false })
    expect(first.file.metadata.author).toBe('Alan')
    const again = stampForExport(first.local, ME, 'Alan', () => { throw new Error('a second share id') })
    expect(again.changed).toBe(false)
    expect(again.file.metadata.shareId).toBe(SHARE)
  })

  it('cleans the author name', () => {
    expect(cleanAuthorName('  Alan  ')).toBe('Alan')
    expect(cleanAuthorName('')).toBeNull()
    expect(cleanAuthorName('   ')).toBeNull()
    expect(cleanAuthorName('a'.repeat(65))).toBeNull()
    expect(cleanAuthorName('Al\u0000an')).toBeNull()
    expect(cleanAuthorName(42)).toBeNull()
  })
})

describe('import', () => {
  it('refuses a file without an author id or a share id', () => {
    const p = base()
    expect(importRejection(p)).toBe('no-author')
    p.metadata.authorId = OTHER
    expect(importRejection(p)).toBe('no-author')
    p.metadata.shareId = SHARE
    expect(importRejection(p)).toBeNull()
  })

  it('never carries imported from the file and marks it by the author id', () => {
    const fromFile = base()
    fromFile.metadata = { ...fromFile.metadata, id: 'user-x', authorId: OTHER, shareId: SHARE, imported: false }
    expect(prepareImport(fromFile, ME).metadata).toMatchObject({ id: '', authorId: OTHER, shareId: SHARE, imported: true })
    expect(prepareImport(fromFile, OTHER).metadata.imported).toBe(false)
  })

  it('round-trips: exporting then importing in the same app is a duplicate, and comes back as yours once purged', async () => {
    const mine = base()
    mine.metadata = { ...mine.metadata, id: '', name: 'Round trip' }
    const saved = await manager.save(mergeForEditor(mine, null, ME))
    const stored = (await manager.get(saved.id as string)) as K2PProfile
    const stamped = stampForExport(stored, ME, 'Alan')
    expect((await manager.saveOwnership(stamped.local)).valid).toBe(true)

    const read = readImport(exportBuffer(stamped.file), validate)
    if (!read.ok) throw new Error(read.reason)
    expect(importRejection(read.profile)).toBeNull()
    expect(read.profile.metadata.author).toBe('Alan')
    const shareId = read.profile.metadata.shareId
    expect(shareIdClash(shareId, await manager.list(), await manager.listDeleted())).toBe('duplicate')

    await manager.delete(stored.metadata.id)
    expect(shareIdClash(shareId, await manager.list(), await manager.listDeleted())).toBe('duplicate-trash')

    await manager.purge(stored.metadata.id)
    expect(shareIdClash(shareId, await manager.list(), await manager.listDeleted())).toBeNull()
    const back = await manager.save(prepareImport(read.profile, ME))
    const reloaded = (await manager.get(back.id as string)) as K2PProfile
    expect(isForeign(reloaded.metadata, ME)).toBe(false)
  })

  it('saves an export stamp without touching the modified date', async () => {
    const p = base()
    p.metadata = { ...p.metadata, id: '', name: 'Dates' }
    const id = (await manager.save(mergeForEditor(p, null, ME))).id as string
    const stored = (await manager.get(id)) as K2PProfile
    const before = stored.metadata.updatedAt
    await new Promise((r) => setTimeout(r, 5))
    await manager.saveOwnership(stampForExport(stored, ME, 'Alan').local)
    expect(((await manager.get(id)) as K2PProfile).metadata.updatedAt).toBe(before)
  })

  it('counts the keys a profile assigns', () => {
    const p = base()
    const before = assignedKeyCount(p)
    p.triggers.left.vkCode = 0
    expect(assignedKeyCount(p)).toBe(before - (base().triggers.left.vkCode > 0 ? 1 : 0))
  })
})

describe('pending import token', () => {
  it('gives the profile once, so two confirms cannot both save', () => {
    const pending = new PendingImport()
    const token = pending.put(base(), 0)
    expect(pending.take(token, 1)).not.toBeNull()
    expect(pending.take(token, 1)).toBeNull()
  })

  it('refuses an expired, a replaced, a canceled or an invented token', () => {
    const pending = new PendingImport()
    const expired = pending.put(base(), 0)
    expect(pending.take(expired, IMPORT_TOKEN_TTL_MS + 1)).toBeNull()

    const old = pending.put(base(), 0)
    const fresh = pending.put(base(), 0)
    expect(pending.take(old, 1)).toBeNull()
    expect(pending.take(fresh, 1)).not.toBeNull()

    const canceled = pending.put(base(), 0)
    pending.cancel(canceled)
    expect(pending.take(canceled, 1)).toBeNull()

    pending.put(base(), 0)
    expect(pending.take('made-up', 1)).toBeNull()
    expect(pending.take(undefined, 1)).toBeNull()
  })

  it('takes the token in import-confirm before its first await', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'main', 'ipc', 'handlers.ts'), 'utf-8')
    const start = src.indexOf('IPC_CHANNELS.PROFILE_IMPORT_CONFIRM')
    const body = src.slice(start, src.indexOf('ipcMain.handle(', start))
    const take = body.indexOf('pendingImport.take(')
    expect(take).toBeGreaterThan(0)
    expect(take).toBeLessThan(body.indexOf('await '))
  })
})
