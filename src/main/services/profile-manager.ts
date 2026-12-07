/**
 * CRUD for .k2p profiles.
 * Live profiles live in %APPDATA%/Key2Pad/profiles/; deleted ones move to profiles/trash/
 * until they are restored or purged. Every write goes through validate().
 */

import { app } from 'electron'
import { existsSync, mkdirSync, promises as fsPromises } from 'node:fs'
import { join } from 'node:path'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'
import { serialize, deserialize, MAX_PROFILE_FILE_BYTES } from './k2p-format'
import {
  CONTROLLER_TYPES,
  GAMEPAD_BUTTONS,
  PROFILE_GENRES,
  STICK_CURVES,
  type K2PProfile,
  type ProfileMetadata
} from '@shared/types'

import { BLOCKED_VK_CODES } from '@shared/keys'
import { isOptionalUuid } from './authorship'

const MAX_FILE_READ_BYTES = 5 * 1024 * 1024
const MAX_TAGS = 10
const MAX_TAG_LENGTH = 24
const ID_PATTERN = /^[a-zA-Z0-9-]+$/

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export interface SaveResult extends ValidationResult {
  id?: string
}

/** Maps a profile id to its file inside dir, or null when the id could escape the folder. */
export function profileFilePath(dir: string, id: unknown): string | null {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return null
  const filename = `${id}.k2p`
  if (path.basename(filename) !== filename) return null
  return join(dir, filename)
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const isNumberIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

export class ProfileManager {
  private readonly profilesDir: string
  private readonly trashDir: string
  private profiles = new Map<string, K2PProfile>()
  private initPromise: Promise<void> | null = null

  constructor() {
    this.profilesDir = join(app.getPath('userData'), 'profiles')
    this.trashDir = join(this.profilesDir, 'trash')
    for (const dir of [this.profilesDir, this.trashDir]) {
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    }
  }

  /** Loads the valid .k2p files from the profiles directory. Concurrent and repeated calls share one promise. */
  public async init(): Promise<void> {
    if (this.initPromise) return this.initPromise
    this.initPromise = (async () => {
      for (const profile of await this.readFolder(this.profilesDir)) {
        this.profiles.set(profile.metadata.id, profile)
      }
    })()
    try {
      await this.initPromise
    } catch (e) {
      this.initPromise = null
      throw e
    }
  }

  private async ready(): Promise<void> {
    if (this.initPromise) await this.initPromise
  }

  /** Reads every valid profile in dir; files that fail to parse or validate are skipped and logged. */
  private async readFolder(dir: string): Promise<K2PProfile[]> {
    const result: K2PProfile[] = []
    for (const file of await fsPromises.readdir(dir)) {
      if (!file.endsWith('.k2p')) continue
      const filepath = join(dir, file)
      try {
        const stats = await fsPromises.stat(filepath)
        if (!stats.isFile() || stats.size > MAX_FILE_READ_BYTES) continue
        const profile = deserialize(await fsPromises.readFile(filepath))
        const validation = this.validate(profile)
        if (!validation.valid) {
          console.error(`Skipped invalid profile ${file}:`, validation.errors.join(', '))
          continue
        }
        if (`${profile.metadata.id}.k2p` !== file) {
          console.error(`Skipped profile ${file}: its id does not match the file name`)
          continue
        }
        result.push(profile)
      } catch (err) {
        console.error(`Failed to load profile ${file}:`, err)
      }
    }
    return result
  }

  async list(): Promise<ProfileMetadata[]> {
    await this.ready()
    return Array.from(this.profiles.values()).map((p) => p.metadata)
  }

  async get(id: string): Promise<K2PProfile | null> {
    await this.ready()
    return this.profiles.get(id) ?? null
  }

  async hasFile(id: string): Promise<boolean> {
    const filepath = profileFilePath(this.profilesDir, id)
    return filepath !== null && existsSync(filepath)
  }

  async isLive(id: string): Promise<boolean> {
    await this.ready()
    return this.profiles.has(id)
  }

  async isInTrash(id: string): Promise<boolean> {
    const filepath = profileFilePath(this.trashDir, id)
    return filepath !== null && existsSync(filepath)
  }

  async trashIds(): Promise<Set<string>> {
    const files = await fsPromises.readdir(this.trashDir)
    return new Set(files.filter((f) => f.endsWith('.k2p')).map((f) => f.slice(0, -4)))
  }

  /**
   * Saves a profile coming from the editor. The main process owns the id: an empty id becomes
   * a new user-<uuid>; any other id must belong to a live profile.
   */
  async save(profile: K2PProfile): Promise<SaveResult> {
    await this.ready()
    const requested = profile?.metadata?.id
    if (requested === '' || requested === undefined) {
      profile.metadata.id = `user-${randomUUID()}`
    } else if (typeof requested !== 'string' || !this.profiles.has(requested)) {
      return { valid: false, errors: ['Unknown profile id'] }
    }
    return this.write(profile)
  }

  /** Writes a profile under its own id, live or not. Used for factory profiles and restores of the originals. */
  async install(profile: K2PProfile): Promise<SaveResult> {
    await this.ready()
    return this.write(profile)
  }

  /** Rewrites a live profile after an export stamped its author and share ids, keeping its dates. */
  async saveOwnership(profile: K2PProfile): Promise<SaveResult> {
    await this.ready()
    if (!this.profiles.has(profile?.metadata?.id)) return { valid: false, errors: ['Unknown profile id'] }
    return this.write(profile, false)
  }

  /**
   * Rewrites every live and trashed profile that fix returns a new version of, keeping dates.
   * Files that do not load are left as they are. Used by one-time migrations.
   */
  async rewriteAll(fix: (profile: K2PProfile) => K2PProfile | null): Promise<{ rewritten: number; failed: number }> {
    await this.ready()
    let rewritten = 0
    let failed = 0
    const rewrite = async (profile: K2PProfile, dir: string): Promise<void> => {
      const next = fix(structuredClone(profile))
      if (!next) return
      try {
        const res = await this.write(next, false, dir)
        if (res.valid) rewritten++
        else failed++
      } catch (err) {
        console.error(`[PROFILES] Rewriting ${profile.metadata.id} failed:`, err)
        failed++
      }
    }
    for (const profile of Array.from(this.profiles.values())) await rewrite(profile, this.profilesDir)
    for (const profile of await this.readFolder(this.trashDir)) await rewrite(profile, this.trashDir)
    return { rewritten, failed }
  }

  private async write(profile: K2PProfile, touch = true, dir = this.profilesDir): Promise<SaveResult> {
    const validation = this.validate(profile)
    if (!validation.valid) return validation

    const id = profile.metadata.id
    const filepath = profileFilePath(dir, id)
    if (!filepath) return { valid: false, errors: ['Invalid profile ID format'] }

    const now = new Date().toISOString()
    if (!profile.metadata.createdAt) profile.metadata.createdAt = now
    if (touch || !profile.metadata.updatedAt) profile.metadata.updatedAt = now
    profile.metadata.name = profile.metadata.name.trim()
    profile.header = {
      magic: 'K2PF',
      schemaVersion: 1,
      checksum: 0, // serialize() writes the real CRC into the binary header
      flags: 0x01
    }

    const buf = serialize(profile)
    if (buf.length > MAX_PROFILE_FILE_BYTES) {
      return { valid: false, errors: ['Profile is too large'] }
    }
    await fsPromises.writeFile(filepath, buf)
    if (dir === this.profilesDir) this.profiles.set(id, profile)
    return { valid: true, errors: [], id }
  }

  /** Moves a live profile to the trash. */
  async delete(id: string): Promise<boolean> {
    await this.ready()
    const from = profileFilePath(this.profilesDir, id)
    const to = profileFilePath(this.trashDir, id)
    if (!from || !to || !this.profiles.has(id)) return false
    await fsPromises.rename(from, to)
    this.profiles.delete(id)
    return true
  }

  /** Metadata of the profiles in the trash. */
  async listDeleted(): Promise<ProfileMetadata[]> {
    return (await this.readFolder(this.trashDir)).map((p) => p.metadata)
  }

  /** Moves a profile back from the trash. Fails when a live profile already uses the id, since rename would overwrite it. */
  async restore(id: string): Promise<boolean> {
    await this.ready()
    const from = profileFilePath(this.trashDir, id)
    const to = profileFilePath(this.profilesDir, id)
    if (!from || !to || this.profiles.has(id) || existsSync(to) || !existsSync(from)) return false
    const profile = deserialize(await fsPromises.readFile(from))
    if (!this.validate(profile).valid || profile.metadata.id !== id) return false
    await fsPromises.rename(from, to)
    this.profiles.set(id, profile)
    return true
  }

  /** Deletes a trashed profile for good. */
  async purge(id: string): Promise<boolean> {
    const filepath = profileFilePath(this.trashDir, id)
    if (!filepath || !existsSync(filepath)) return false
    await fsPromises.unlink(filepath)
    return true
  }

  /** Deletes a live profile file without going through the trash. Only for retired factory profiles. */
  async removeLive(id: string): Promise<boolean> {
    await this.ready()
    const filepath = profileFilePath(this.profilesDir, id)
    if (!filepath) return false
    try {
      await fsPromises.unlink(filepath)
    } catch {
      // The file may already be gone.
    }
    return this.profiles.delete(id)
  }

  validate(profile: K2PProfile): ValidationResult {
    const errors: string[] = []
    const p = profile as unknown as Record<string, unknown> | null
    if (!p || typeof p !== 'object') return { valid: false, errors: ['Profile must be an object'] }

    const meta = profile.metadata
    if (!meta || typeof meta !== 'object') return { valid: false, errors: ['Missing metadata'] }
    if (typeof meta.id !== 'string' || (meta.id !== '' && !ID_PATTERN.test(meta.id))) {
      errors.push('Invalid profile ID format')
    }
    if (typeof meta.name !== 'string' || meta.name.trim().length === 0 || meta.name.trim().length > 64) {
      errors.push('Profile name is required and must be <= 64 characters')
    }
    if (!isText(meta.description ?? '', 500)) errors.push('Description must be <= 500 characters')
    if (!isText(meta.author ?? '', 64)) errors.push('Author must be <= 64 characters')
    if (!isOptionalUuid(meta.authorId) || !isOptionalUuid(meta.shareId)) {
      errors.push('Author id and share id must be empty or a lowercase UUID v4')
    }
    if (meta.imported !== undefined && typeof meta.imported !== 'boolean') errors.push('Imported must be a boolean')
    if (!isText(meta.game ?? '', 64)) errors.push('Game must be <= 64 characters')
    if (!(PROFILE_GENRES as readonly string[]).includes(meta.genre)) errors.push('Unknown genre')
    if (
      !Array.isArray(meta.tags) ||
      meta.tags.length > MAX_TAGS ||
      !meta.tags.every((t) => isText(t, MAX_TAG_LENGTH) && t.length > 0)
    ) {
      errors.push(`Tags must be up to ${MAX_TAGS} texts of up to ${MAX_TAG_LENGTH} characters`)
    }

    if (!profile.controller || !(CONTROLLER_TYPES as readonly string[]).includes(profile.controller.type)) {
      errors.push('Unknown controller type')
    }

    const usedVkCodes = new Set<number>()
    // allowUnmapped: 0 means "no key" on the D-Pad, sticks and triggers, not on buttons.
    const checkKey = (vk: unknown, where: string, allowUnmapped: boolean): void => {
      if (allowUnmapped && vk === 0) return
      if (typeof vk !== 'number' || !Number.isInteger(vk) || vk < 0x01 || vk > 0xfe) {
        errors.push(`Invalid key code for ${where}`)
        return
      }
      if (BLOCKED_VK_CODES.has(vk)) errors.push(`System key 0x${vk.toString(16)} cannot be mapped (${where})`)
      if (usedVkCodes.has(vk)) errors.push(`Duplicate key 0x${vk.toString(16)} (${where})`)
      usedVkCodes.add(vk)
    }

    const buttons = profile.mapping?.buttons
    if (!Array.isArray(buttons) || buttons.length === 0) {
      errors.push('At least one button mapping is required')
    } else {
      for (const btn of buttons) {
        if (!btn || !(GAMEPAD_BUTTONS as readonly string[]).includes(btn.button)) {
          errors.push('Unknown gamepad button')
          continue
        }
        if (!isText(btn.label ?? '', 32)) errors.push(`Label too long (button ${btn.button})`)
        checkKey(btn.vkCode, `button ${btn.button}`, false)
      }
    }

    const dpad = profile.mapping?.dpad
    if (!dpad || typeof dpad !== 'object') {
      errors.push('Missing D-Pad mapping')
    } else {
      for (const dir of ['up', 'down', 'left', 'right'] as const) checkKey(dpad[dir], `D-Pad ${dir}`, true)
    }

    if (!profile.sticks || typeof profile.sticks !== 'object') {
      errors.push('Missing stick configuration')
    } else {
      for (const side of ['left', 'right'] as const) {
        const stick = profile.sticks[side]
        if (!stick || typeof stick !== 'object') {
          errors.push(`Missing ${side} stick`)
          continue
        }
        for (const dir of ['up', 'down', 'left', 'right'] as const) checkKey(stick[dir], `${side} stick ${dir}`, true)
        if (!isNumberIn(stick.deadzone, 0, 0.5)) errors.push(`${side} stick deadzone must be 0.0-0.5`)
        if (!isNumberIn(stick.sensitivity, 0.1, 3.0)) errors.push(`${side} stick sensitivity must be 0.1-3.0`)
        if (!(STICK_CURVES as readonly string[]).includes(stick.curveType)) errors.push(`Unknown ${side} stick curve`)
        // Optional: profiles saved before 2.2 have no stick ramp, and missing means none.
        if (stick.rampTimeMs !== undefined && !isNumberIn(stick.rampTimeMs, 0, 5000)) {
          errors.push(`${side} stick ramp must be 0-5000 ms`)
        }
        // Optional since 2.2: 0 releases at once. From 100 ms up, a stick let go from full travel
        // takes at least RESUME_MS (stick-ramp.ts) to reach center: the time in which a release
        // of 0 still picks it up again.
        const release = stick.releaseTimeMs
        if (release !== undefined && release !== 0 && !isNumberIn(release, 100, 5000)) {
          errors.push(`${side} stick release must be 0 or 100-5000 ms`)
        }
      }
    }

    if (!profile.triggers || typeof profile.triggers !== 'object') {
      errors.push('Missing trigger configuration')
    } else {
      for (const side of ['left', 'right'] as const) {
        const trigger = profile.triggers[side]
        if (!trigger || typeof trigger !== 'object') {
          errors.push(`Missing ${side} trigger`)
          continue
        }
        checkKey(trigger.vkCode, `${side} trigger`, true)
        if (typeof trigger.digital !== 'boolean') errors.push(`${side} trigger digital flag must be a boolean`)
        if (!isNumberIn(trigger.threshold, 0, 1)) errors.push(`${side} trigger threshold must be 0.0-1.0`)
        if (!isNumberIn(trigger.rampTimeMs, 0, 5000)) errors.push(`${side} trigger ramp must be 0-5000 ms`)
        // Optional driving settings since 2.2.
        if (trigger.releaseTimeMs !== undefined && !isNumberIn(trigger.releaseTimeMs, 0, 5000)) {
          errors.push(`${side} trigger release must be 0-5000 ms`)
        }
        if (trigger.maxValue !== undefined && !isNumberIn(trigger.maxValue, 0.5, 1)) {
          errors.push(`${side} trigger cap must be 0.5-1.0`)
        }
        if (trigger.startValue !== undefined && !isNumberIn(trigger.startValue, 0, 0.3)) {
          errors.push(`${side} trigger start must be 0.0-0.3`)
        }
        const top = trigger.maxValue ?? 1
        const start = trigger.startValue ?? 0
        if (start >= top) errors.push(`${side} trigger start must be below its cap`)
        if (trigger.level !== undefined) {
          const level = trigger.level
          if (!level || typeof level !== 'object' || !isNumberIn(level.value, 0.2, 1)) {
            errors.push(`${side} trigger level must be 0.2-1.0`)
          } else {
            if (level.value > top) errors.push(`${side} trigger level must not exceed its cap`)
            if (start >= level.value) errors.push(`${side} trigger start must be below its level`)
            // One key may be the level of both triggers (a single modifier for LT and RT).
            const sharedLevel = side === 'right' && level.vkCode === profile.triggers.left?.level?.vkCode
            if (sharedLevel) {
              if (typeof level.vkCode !== 'number' || !Number.isInteger(level.vkCode) || level.vkCode < 0x01 || level.vkCode > 0xfe) {
                errors.push(`Invalid key code for ${side} trigger level`)
              }
            } else {
              checkKey(level.vkCode, `${side} trigger level`, false)
            }
          }
        }
      }
    }

    if (profile.overlay) {
      if (!isNumberIn(profile.overlay.opacity, 0, 1)) errors.push('Overlay opacity must be 0.0-1.0')
      if (!isNumberIn(profile.overlay.scale, 0.3, 2.0)) errors.push('Overlay scale must be 0.3-2.0')
    }

    return { valid: errors.length === 0, errors }
  }

  getProfilesDir(): string {
    return this.profilesDir
  }
}
