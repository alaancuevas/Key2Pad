/**
 * CRUD for .k2p profiles.
 * Stores profiles in %APPDATA%/Key2Pad/profiles/
 * Validates a profile before saving it.
 */

import { app } from 'electron'
import { existsSync, mkdirSync, promises as fsPromises } from 'node:fs'
import { join } from 'node:path'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'
import { serialize, deserialize, K2PFormatError } from './k2p-format'
import type { K2PProfile, ProfileMetadata, K2PHeader } from '@shared/types'

// System keys that a profile must not map.
const BLOCKED_VK_CODES = new Set([
  0x5b, // Left Win
  0x5c, // Right Win
  0x2c, // Print Screen
  0x91, // Scroll Lock
  0x13  // Pause/Break
])

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export class ProfileManager {
  private readonly profilesDir: string
  private profiles = new Map<string, K2PProfile>()
  private initPromise: Promise<void> | null = null

  constructor() {
    this.profilesDir = join(app.getPath('userData'), 'profiles')
    if (!existsSync(this.profilesDir)) {
      mkdirSync(this.profilesDir, { recursive: true })
    }
  }

  /** Loads the .k2p files from the profiles directory (files over 5 MB are skipped). Concurrent and repeated calls share one promise. */
  public async init(): Promise<void> {
    if (this.initPromise) return this.initPromise
    this.initPromise = (async () => {
      const files = await fsPromises.readdir(this.profilesDir)
      for (const file of files) {
        if (!file.endsWith('.k2p')) continue
        try {
          const filepath = join(this.profilesDir, file)
          const stats = await fsPromises.stat(filepath)
          if (stats.size > 5 * 1024 * 1024) continue
          const buf = await fsPromises.readFile(filepath)
          const profile = deserialize(buf)
          this.profiles.set(profile.metadata.id, profile)
        } catch (err) {
          console.error(`Failed to load profile ${file}:`, err)
        }
      }
    })()
    try {
      await this.initPromise
    } catch (e) {
      this.initPromise = null
      throw e
    }
  }

  async list(): Promise<ProfileMetadata[]> {
    if (this.initPromise) await this.initPromise
    return Array.from(this.profiles.values()).map((p) => p.metadata)
  }

  async get(id: string): Promise<K2PProfile | null> {
    if (this.initPromise) await this.initPromise
    return this.profiles.get(id) ?? null
  }

  async save(profile: K2PProfile): Promise<ValidationResult> {
    if (this.initPromise) await this.initPromise

    const validation = this.validate(profile)
    if (!validation.valid) return validation

    const id = profile.metadata.id || randomUUID()
    if (!/^[a-zA-Z0-9-]+$/.test(id)) {
      return { valid: false, errors: ['Invalid profile ID format'] }
    }
    profile.metadata.id = id

    const filename = `${id}.k2p`
    if (path.basename(filename) !== filename) {
      return { valid: false, errors: ['Access Denied: Path traversal attempt'] }
    }
    const filepath = join(this.profilesDir, filename)

    const now = new Date().toISOString()
    if (!profile.metadata.createdAt) {
      profile.metadata.createdAt = now
    }
    profile.metadata.updatedAt = now

    profile.header = {
      magic: 'K2PF',
      schemaVersion: 1,
      checksum: 0, // serialize() writes the real CRC into the binary header
      flags: 0x01
    }

    const buf = serialize(profile)
    await fsPromises.writeFile(filepath, buf)
    this.profiles.set(profile.metadata.id, profile)

    return { valid: true, errors: [] }
  }

  async delete(id: string): Promise<boolean> {
    if (this.initPromise) await this.initPromise

    if (!/^[a-zA-Z0-9-]+$/.test(id)) {
      return false
    }
    const filename = `${id}.k2p`
    if (path.basename(filename) !== filename) {
      return false
    }
    const filepath = join(this.profilesDir, filename)
    try {
      await fsPromises.unlink(filepath)
    } catch {
      // The file may already be gone.
    }
    return this.profiles.delete(id)
  }

  validate(profile: K2PProfile): ValidationResult {
    const errors: string[] = []

    if (!profile.metadata) {
      errors.push('Missing metadata')
      return { valid: false, errors }
    }
    if (!profile.metadata.name || profile.metadata.name.length > 64) {
      errors.push('Profile name is required and must be <= 64 characters')
    }
    if (profile.metadata.description && profile.metadata.description.length > 500) {
      errors.push('Description must be <= 500 characters')
    }

    if (!profile.mapping?.buttons || profile.mapping.buttons.length === 0) {
      errors.push('At least one button mapping is required')
    } else {
      const usedVkCodes = new Set<number>()

      for (const btn of profile.mapping.buttons) {
        if (btn.vkCode < 0x01 || btn.vkCode > 0xfe) {
          errors.push(`Invalid VK code 0x${btn.vkCode.toString(16)} for button ${btn.button}`)
        }
        if (BLOCKED_VK_CODES.has(btn.vkCode)) {
          errors.push(`System key 0x${btn.vkCode.toString(16)} cannot be mapped (button ${btn.button})`)
        }
        if (usedVkCodes.has(btn.vkCode)) {
          errors.push(`Duplicate VK code 0x${btn.vkCode.toString(16)} in button mappings`)
        }
        usedVkCodes.add(btn.vkCode)
      }

      if (profile.mapping.dpad) {
        for (const dir of [profile.mapping.dpad.up, profile.mapping.dpad.down, profile.mapping.dpad.left, profile.mapping.dpad.right]) {
          if (dir !== 0) {
            if (usedVkCodes.has(dir)) {
              errors.push(`Duplicate VK code 0x${dir.toString(16)} in dpad`)
            }
            usedVkCodes.add(dir)
          }
        }
      }

      if (profile.sticks) {
        for (const side of ['left', 'right'] as const) {
          const stick = profile.sticks[side]
          for (const dir of [stick.up, stick.down, stick.left, stick.right]) {
            if (dir !== 0) {
              if (usedVkCodes.has(dir)) {
                errors.push(`Duplicate VK code 0x${dir.toString(16)} in ${side} stick`)
              }
              usedVkCodes.add(dir)
              if (BLOCKED_VK_CODES.has(dir)) {
                errors.push(`System key 0x${dir.toString(16)} cannot be mapped (${side} stick)`)
              }
            }
          }
        }
      }

      if (profile.triggers) {
        for (const side of ['left', 'right'] as const) {
          const vk = profile.triggers[side].vkCode
          if (vk !== 0) {
            if (usedVkCodes.has(vk)) {
              errors.push(`Duplicate VK code 0x${vk.toString(16)} in ${side} trigger`)
            }
            usedVkCodes.add(vk)
          }
        }
      }
    }

    if (profile.sticks) {
      for (const side of ['left', 'right'] as const) {
        const stick = profile.sticks[side]
        if (stick.deadzone < 0.0 || stick.deadzone > 0.5) {
          errors.push(`${side} stick deadzone must be 0.0-0.5 (got ${stick.deadzone})`)
        }
        if (stick.sensitivity < 0.1 || stick.sensitivity > 3.0) {
          errors.push(`${side} stick sensitivity must be 0.1-3.0 (got ${stick.sensitivity})`)
        }
      }
    }

    if (profile.overlay) {
      if (profile.overlay.opacity < 0.0 || profile.overlay.opacity > 1.0) {
        errors.push(`Overlay opacity must be 0.0-1.0 (got ${profile.overlay.opacity})`)
      }
      if (profile.overlay.scale < 0.3 || profile.overlay.scale > 2.0) {
        errors.push(`Overlay scale must be 0.3-2.0 (got ${profile.overlay.scale})`)
      }
    }

    return { valid: errors.length === 0, errors }
  }

  getProfilesDir(): string {
    return this.profilesDir
  }
}
