import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isAllowedExternalUrl } from '../src/main/services/external-links'

const ROOT = join(__dirname, '..')
const TRAY_DIR = join(ROOT, 'resources', 'tray')
const STATES = ['stopped', 'running', 'paused'] as const

interface IcoEntry {
  size: number
  data: Buffer
}

/** Directory of an .ico file: one entry per image, with its bytes. */
function readIco(buf: Buffer): IcoEntry[] {
  expect(buf.readUInt16LE(0)).toBe(0)
  expect(buf.readUInt16LE(2)).toBe(1)
  const count = buf.readUInt16LE(4)
  const entries: IcoEntry[] = []
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16
    const size = buf[o] === 0 ? 256 : buf[o]
    const length = buf.readUInt32LE(o + 8)
    const offset = buf.readUInt32LE(o + 12)
    entries.push({ size, data: buf.subarray(offset, offset + length) })
  }
  return entries
}

/** RGBA of one pixel of a 32-bit BMP entry (rows stored bottom-up, BGRA). */
function pixel(entry: IcoEntry, x: number, y: number): [number, number, number, number] {
  const header = entry.data.readUInt32LE(0)
  const row = entry.size - 1 - y
  const o = header + (row * entry.size + x) * 4
  return [entry.data[o + 2], entry.data[o + 1], entry.data[o], entry.data[o + 3]]
}

/** The center of the status dot, at (25, 25) of the 32-unit drawing. */
function dotColor(entry: IcoEntry): [number, number, number, number] {
  const c = Math.floor((25 * entry.size) / 32)
  return pixel(entry, c, c)
}

const icon = (state: string): IcoEntry[] => readIco(readFileSync(join(TRAY_DIR, `${state}.ico`)))

describe('tray icons', () => {
  it('ships one ico per state with the 16 to 32 px sizes Windows asks for', () => {
    for (const state of STATES) {
      const sizes = icon(state).map((e) => e.size)
      expect(sizes).toEqual(expect.arrayContaining([16, 20, 24, 32]))
    }
  })

  it('draws the dot gray when stopped, green when running and yellow when paused, at 16 and 32 px', () => {
    for (const size of [16, 32]) {
      const color = (state: string): [number, number, number, number] =>
        dotColor(icon(state).find((e) => e.size === size) as IcoEntry)
      const [sr, sg, sb, sa] = color('stopped')
      expect(sa).toBe(255)
      expect(Math.max(sr, sg, sb) - Math.min(sr, sg, sb)).toBeLessThan(40)
      const [rr, rg, rb] = color('running')
      expect(rg).toBeGreaterThan(160)
      expect(rr).toBeLessThan(90)
      expect(rb).toBeLessThan(160)
      const [pr, pg, pb] = color('paused')
      expect(pr).toBeGreaterThan(180)
      expect(pg).toBeGreaterThan(150)
      expect(pb).toBeLessThan(90)
    }
  })

  it('packs the icos as extra resources, without the SVG masters', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf-8'))
    const tray = (pkg.build.extraResources as { from: string; to: string; filter?: string[] }[]).find(
      (r) => r.from === 'resources/tray'
    )
    expect(tray).toEqual({ from: 'resources/tray', to: 'tray', filter: ['*.ico'] })
  })

  it('loads the icos from disk and never builds the icon from an SVG', () => {
    const src = readFileSync(join(ROOT, 'src', 'main', 'windows', 'tray.ts'), 'utf-8')
    expect(src).not.toMatch(/createFromDataURL|image\/svg/)
    expect(src).toMatch(/createFromPath\(/)
    expect(src).toMatch(/createFromBuffer\(/)
  })

  it('embeds a 32 px PNG fallback for a missing or unreadable ico', () => {
    const src = readFileSync(join(ROOT, 'src', 'main', 'windows', 'tray.ts'), 'utf-8')
    const b64 = /FALLBACK_PNG_BASE64 =\s*'([A-Za-z0-9+/=]+)'/.exec(src)?.[1]
    expect(b64).toBeDefined()
    const png = Buffer.from(b64 as string, 'base64')
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(png.readUInt32BE(16)).toBe(32)
    expect(png.readUInt32BE(20)).toBe(32)
  })
})

describe('external links', () => {
  it('opens only https links on github.com and ko-fi.com', () => {
    expect(isAllowedExternalUrl('https://github.com/sponsors/alaancuevas')).toBe(true)
    expect(isAllowedExternalUrl('https://github.com/alaancuevas/Key2Pad/issues/new?title=x')).toBe(true)
    expect(isAllowedExternalUrl('https://ko-fi.com/aroycuevas')).toBe(true)
    expect(isAllowedExternalUrl('http://github.com/alaancuevas')).toBe(false)
    expect(isAllowedExternalUrl('https://github.com.evil.example/')).toBe(false)
    expect(isAllowedExternalUrl('https://evil.example/github.com')).toBe(false)
    expect(isAllowedExternalUrl('https://user@github.com/')).toBe(false)
    expect(isAllowedExternalUrl('https://github.com:8443/')).toBe(false)
    expect(isAllowedExternalUrl('file:///C:/Windows/system32/calc.exe')).toBe(false)
    expect(isAllowedExternalUrl('not a url')).toBe(false)
    expect(isAllowedExternalUrl(undefined)).toBe(false)
  })
})
