import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const userData = mkdtempSync(join(tmpdir(), 'k2p-transfer-'))
jest.mock('electron', () => ({ app: { getPath: () => userData } }))

import { ProfileManager } from '../src/main/services/profile-manager'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import {
  exportBuffer,
  exportFileName,
  isInsideDir,
  normalize,
  readBounded,
  readImport
} from '../src/main/services/profile-transfer'
import type { K2PProfile } from '../src/shared/types'

const manager = new ProfileManager()
const validate = (p: K2PProfile): { valid: boolean; errors: string[] } => manager.validate(p)
const clone = (p: K2PProfile): K2PProfile => JSON.parse(JSON.stringify(p))

const crcTable = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[i] = c
}
function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** Builds a .k2p file around raw JSON text, so keys like __proto__ reach the file as written. */
function rawK2p(jsonText: string, schemaVersion = 1): Buffer {
  const json = Buffer.from(jsonText, 'utf-8')
  const body = gzipSync(json)
  const header = Buffer.alloc(16)
  header.write('K2PF', 0, 4, 'ascii')
  header.writeUInt16LE(schemaVersion, 4)
  header.writeUInt16LE(0x01, 6)
  header.writeUInt32LE(crc32(json), 8)
  header.writeUInt32LE(body.length, 12)
  return Buffer.concat([header, body])
}

const payloadText = (p: K2PProfile): string => {
  const { header: _, ...payload } = clone(p)
  return JSON.stringify(payload)
}

const sample = DEFAULT_PROFILES[0]

describe('profile import and export', () => {
  it('round-trips an exported profile to its normalized form', () => {
    const edited = clone(sample)
    edited.metadata.name = 'Mi perfil'
    const res = readImport(exportBuffer(edited), validate)
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.profile).toEqual(normalize(edited))
  })

  it('ignores the id and the dates of the file', () => {
    const p = clone(sample)
    p.metadata.createdAt = '2020-01-01T00:00:00.000Z'
    p.metadata.updatedAt = '2020-01-02T00:00:00.000Z'
    const res = readImport(rawK2p(payloadText(p)), validate)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(sample.metadata.id).not.toBe('')
    expect(res.profile.metadata.id).toBe('')
    expect(res.profile.metadata.createdAt).toBe('')
    expect(res.profile.metadata.updatedAt).toBe('')
  })

  it('drops unknown keys, __proto__ included', () => {
    const payload = JSON.parse(payloadText(sample))
    payload.extra = 'x'
    payload.overlay = { ...payload.overlay, theme: 'x'.repeat(5000) }
    payload.mapping.buttons[0].extra = 'y'
    const text = JSON.stringify(payload)
      .replace(/^\{/, '{"__proto__":{"polluted":true},')
      .replace('"metadata":{', '"metadata":{"__proto__":{"polluted":true},')
    const res = readImport(rawK2p(text), validate)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const root = res.profile as unknown as Record<string, unknown>
    expect(Object.keys(root).sort()).toEqual(
      ['controller', 'header', 'input', 'mapping', 'metadata', 'overlay', 'sticks', 'triggers'].sort()
    )
    expect(Object.prototype.hasOwnProperty.call(root, '__proto__')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(res.profile.metadata, '__proto__')).toBe(false)
    expect(Object.keys(res.profile.mapping.buttons[0]).sort()).toEqual(['button', 'label', 'vkCode'])
    expect(res.profile.overlay.theme).toBe('default')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('rejects a file from a newer schema', () => {
    expect(readImport(rawK2p(payloadText(sample), 2), validate)).toEqual({ ok: false, reason: 'newer' })
  })

  it('reads the schema version from the binary header, not from a header key in the JSON', () => {
    const payload = JSON.parse(payloadText(sample))
    payload.header = { magic: 'K2PF', schemaVersion: 1, checksum: 0, flags: 1 }
    expect(readImport(rawK2p(JSON.stringify(payload), 2), validate)).toEqual({ ok: false, reason: 'newer' })
  })

  it('rejects broken files as format errors', () => {
    const good = rawK2p(payloadText(sample))
    const badCrc = Buffer.from(good)
    badCrc.writeUInt32LE((badCrc.readUInt32LE(8) ^ 1) >>> 0, 8)
    const bomb = rawK2p('x'.repeat(2 * 1024 * 1024))
    const cases: Buffer[] = [
      good.subarray(0, 10),
      good.subarray(0, good.length - 5),
      badCrc,
      rawK2p('{"metadata": '),
      bomb,
      rawK2p(payloadText(sample), 0),
      Buffer.from('hola, no soy un perfil')
    ]
    for (const buf of cases) expect(readImport(buf, validate)).toMatchObject({ ok: false, reason: 'format' })
  })

  it('runs the strict validator', () => {
    const p = clone(sample)
    p.mapping.buttons[1].vkCode = p.mapping.buttons[0].vkCode
    const res = readImport(rawK2p(payloadText(p)), validate)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.reason).toBe('invalid')
      expect(res.errors?.some((e) => e.startsWith('Duplicate key'))).toBe(true)
    }
  })

  it('never throws on broken shapes', () => {
    const shapes: unknown[] = [
      null,
      'texto',
      5,
      [],
      { metadata: null },
      { metadata: [], mapping: 'x' },
      { mapping: { buttons: [null, 'a', 3, []], dpad: [] } },
      { sticks: [], triggers: null, overlay: 'x', controller: 7 },
      { metadata: { tags: 'x', name: { a: 1 } } }
    ]
    for (const shape of shapes) {
      expect(() => normalize(shape)).not.toThrow()
      const res = readImport(rawK2p(JSON.stringify(shape)), validate)
      expect(res).toMatchObject({ ok: false })
    }
  })

  it('builds file names Windows accepts', () => {
    expect(exportFileName('Hollow Knight · mío')).toBe('Hollow Knight · mío.k2p')
    expect(exportFileName('a/b:c')).toBe('abc.k2p')
    expect(exportFileName('CON')).toBe('perfil.k2p')
    expect(exportFileName('con.txt')).toBe('perfil.k2p')
    expect(exportFileName('nul.tar.gz')).toBe('perfil.k2p')
    expect(exportFileName('COM¹')).toBe('perfil.k2p')
    expect(exportFileName('LPT3')).toBe('perfil.k2p')
    expect(exportFileName('..')).toBe('perfil.k2p')
    expect(exportFileName('')).toBe('perfil.k2p')
    expect(exportFileName(undefined)).toBe('perfil.k2p')
    expect(exportFileName('fin. ')).toBe('fin.k2p')
    expect(exportFileName('🎮'.repeat(80))).toBe(`${'🎮'.repeat(64)}.k2p`)
    expect(exportFileName('a\u0000b\u001fc')).toBe('abc.k2p')
  })

  it('reads at most the cap plus one byte', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'k2p-read-'))
    const atCap = join(dir, 'cap.k2p')
    const overCap = join(dir, 'over.k2p')
    const folder = join(dir, 'folder.k2p')
    writeFileSync(atCap, Buffer.alloc(100, 1))
    writeFileSync(overCap, Buffer.alloc(101, 1))
    mkdirSync(folder)
    const ok = await readBounded(atCap, 100)
    expect(ok.ok && ok.buf.length).toBe(100)
    expect(await readBounded(overCap, 100)).toEqual({ ok: false, reason: 'too-large' })
    expect(await readBounded(folder, 100)).toEqual({ ok: false, reason: 'format' })
  })

  it('tells when a path is inside the profiles folder', () => {
    const dir = join(userData, 'profiles')
    expect(isInsideDir(dir, join(dir, 'x.k2p'))).toBe(true)
    expect(isInsideDir(dir, join(dir, 'trash', 'x.k2p'))).toBe(true)
    expect(isInsideDir(dir, dir)).toBe(true)
    expect(isInsideDir(dir, join(dir, '..', 'x.k2p'))).toBe(false)
    expect(isInsideDir(dir, join(dir, '..foo', 'x.k2p'))).toBe(true)
    expect(isInsideDir(dir, join(userData, 'profiles-copy', 'x.k2p'))).toBe(false)
  })
})
