/**
 * Import and export of single .k2p profiles.
 * Kept free of Electron imports so it can be tested; the dialogs live in the IPC handlers.
 */

import { promises as fsPromises } from 'node:fs'
import * as path from 'node:path'
import type { K2PProfile, ProfileTransferFailure } from '@shared/types'
import { CURRENT_SCHEMA_VERSION, deserialize, serialize } from './k2p-format'
import { defaultInput, defaultOverlay, makeHeader } from './default-profiles'

type Validate = (profile: K2PProfile) => { valid: boolean; errors: string[] }

export type ImportResult =
  | { ok: true; profile: K2PProfile }
  | { ok: false; reason: Extract<ProfileTransferFailure, 'format' | 'newer' | 'invalid'>; errors?: string[] }

export type BoundedRead =
  | { ok: true; buf: Buffer }
  | { ok: false; reason: Extract<ProfileTransferFailure, 'format' | 'too-large'> }

const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i
const FORBIDDEN_FILE_CHARS = '<>:"/\\|?*'
const MAX_FILE_NAME_CHARS = 64

/** Returns v when it is a plain object, otherwise an empty one, so reading a field never throws. */
function record(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

const optionalText = (v: unknown): unknown => (v === undefined ? '' : v)

function stick(raw: unknown): Record<string, unknown> {
  const s = record(raw)
  return {
    up: s.up,
    down: s.down,
    left: s.left,
    right: s.right,
    deadzone: s.deadzone,
    sensitivity: s.sensitivity,
    curveType: s.curveType,
    // Optional since 2.2: left out when absent so a 2.1 profile stays as it was.
    ...(s.rampTimeMs === undefined ? {} : { rampTimeMs: s.rampTimeMs }),
    ...(s.releaseTimeMs === undefined ? {} : { releaseTimeMs: s.releaseTimeMs })
  }
}

function trigger(raw: unknown): Record<string, unknown> {
  const t = record(raw)
  const level = t.level === undefined ? undefined : record(t.level)
  return {
    vkCode: t.vkCode,
    digital: t.digital,
    threshold: t.threshold,
    rampTimeMs: t.rampTimeMs,
    // Optional since 2.2: left out when absent so an older profile stays as it was.
    ...(t.releaseTimeMs === undefined ? {} : { releaseTimeMs: t.releaseTimeMs }),
    ...(t.maxValue === undefined ? {} : { maxValue: t.maxValue }),
    ...(t.startValue === undefined ? {} : { startValue: t.startValue }),
    ...(level === undefined ? {} : { level: { vkCode: level.vkCode, value: level.value } })
  }
}

/**
 * Builds a new profile from the known fields only. Id and dates are left empty, so saving it
 * creates a new user-<uuid> profile. Wrong types are copied as they are for validate() to reject.
 * authorId and shareId are copied; imported is not.
 */
export function normalize(raw: unknown): K2PProfile {
  const p = record(raw)
  const meta = record(p.metadata)
  const mapping = record(p.mapping)
  const dpad = record(mapping.dpad)
  const sticks = record(p.sticks)
  const triggers = record(p.triggers)
  const overlay = record(p.overlay)
  const fallbackOverlay = defaultOverlay()

  return {
    header: makeHeader(),
    metadata: {
      id: '',
      name: meta.name,
      description: optionalText(meta.description),
      author: optionalText(meta.author),
      game: optionalText(meta.game),
      genre: meta.genre,
      tags: Array.isArray(meta.tags) ? [...meta.tags] : meta.tags,
      createdAt: '',
      updatedAt: '',
      // Ownership travels in the file; imported never does, the importing side decides it.
      authorId: meta.authorId,
      shareId: meta.shareId
    },
    controller: { type: record(p.controller).type },
    mapping: {
      buttons: Array.isArray(mapping.buttons)
        ? mapping.buttons.map((b) => {
            const btn = record(b)
            return { button: btn.button, vkCode: btn.vkCode, label: optionalText(btn.label) }
          })
        : mapping.buttons,
      dpad: { up: dpad.up, down: dpad.down, left: dpad.left, right: dpad.right }
    },
    sticks: { left: stick(sticks.left), right: stick(sticks.right) },
    triggers: { left: trigger(triggers.left), right: trigger(triggers.right) },
    overlay: {
      ...fallbackOverlay,
      opacity: overlay.opacity === undefined ? fallbackOverlay.opacity : overlay.opacity,
      scale: overlay.scale === undefined ? fallbackOverlay.scale : overlay.scale
    },
    input: defaultInput()
  } as unknown as K2PProfile
}

/** Parses an imported file: format, schema version, known fields, then the strict validator. */
export function readImport(buf: Buffer, validate: Validate): ImportResult {
  let parsed: K2PProfile
  try {
    parsed = deserialize(buf)
  } catch {
    return { ok: false, reason: 'format' }
  }
  const version = parsed.header.schemaVersion
  if (version > CURRENT_SCHEMA_VERSION) return { ok: false, reason: 'newer' }
  if (version < 1) return { ok: false, reason: 'format' }

  const profile = normalize(parsed)
  const validation = validate(profile)
  if (!validation.valid) return { ok: false, reason: 'invalid', errors: validation.errors }
  return { ok: true, profile }
}

/** The bytes of an exported file: only known fields, no id and no dates. */
export function exportBuffer(profile: K2PProfile): Buffer {
  return serialize(normalize(profile))
}

/** A file name Windows accepts, built from the profile name. */
export function exportFileName(name: unknown): string {
  const kept = Array.from(typeof name === 'string' ? name : '').filter((ch) => {
    const code = ch.codePointAt(0) ?? 0
    return code >= 0x20 && code !== 0x7f && !FORBIDDEN_FILE_CHARS.includes(ch)
  })
  const trimEnd = (s: string): string => s.replace(/[. ]+$/u, '')
  let base = trimEnd(Array.from(trimEnd(kept.join('').trim())).slice(0, MAX_FILE_NAME_CHARS).join(''))
  if (!base || RESERVED_WINDOWS_NAME.test(base.split('.')[0].trim())) base = 'perfil'
  return `${base}.k2p`
}

/** Reads at most max + 1 bytes in one open, so a file that grows after a size check cannot slip past. */
export async function readBounded(filePath: string, max: number): Promise<BoundedRead> {
  const handle = await fsPromises.open(filePath, 'r')
  try {
    if (!(await handle.stat()).isFile()) return { ok: false, reason: 'format' }
    const buf = Buffer.alloc(max + 1)
    let total = 0
    while (total < buf.length) {
      const { bytesRead } = await handle.read(buf, total, buf.length - total, total)
      if (bytesRead === 0) break
      total += bytesRead
    }
    if (total > max) return { ok: false, reason: 'too-large' }
    return { ok: true, buf: buf.subarray(0, total) }
  } finally {
    await handle.close()
  }
}

/** True when target is dir itself or anything inside it. */
export function isInsideDir(dir: string, target: string): boolean {
  const rel = path.relative(path.resolve(dir), path.resolve(target))
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
}
