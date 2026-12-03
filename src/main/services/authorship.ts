/**
 * Who owns a profile, and what each write path may change.
 * Kept free of Electron and the addon so it can be tested.
 *
 * The lock only holds inside Key2Pad as published: the files carry no signature.
 */

import { randomUUID } from 'node:crypto'
import type { K2PProfile, ProfileMetadata, ProfileTransferFailure } from '@shared/types'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export const MAX_AUTHOR_NAME = 64
export const IMPORT_TOKEN_TTL_MS = 5 * 60 * 1000

/** Name and details a foreign profile keeps from disk, whatever the editor sends. */
const LOCKED_FIELDS = ['name', 'description', 'author', 'game', 'genre', 'tags'] as const

type Ownership = Pick<ProfileMetadata, 'authorId' | 'imported'>

/** C0 and C1 control characters, checked by code so the source has no control-range regex. */
const hasControlChar = (s: string): boolean =>
  Array.from(s).some((ch) => {
    const code = ch.codePointAt(0) ?? 0
    return code < 0x20 || (code >= 0x7f && code <= 0x9f)
  })

export const isUuidV4 = (v: unknown): v is string => typeof v === 'string' && UUID_V4.test(v)

/** Absent, empty or a lowercase v4 UUID: the shape validate() accepts for authorId and shareId. */
export const isOptionalUuid = (v: unknown): boolean => v === undefined || v === '' || isUuidV4(v)

/** Foreign means imported from a file another installation exported. A lost config never turns your own profiles foreign. */
export function isForeign(meta: Ownership, myAuthorId: string): boolean {
  return meta.imported === true && meta.authorId !== myAuthorId
}

/** Trimmed author name for an export, or null when it is empty, too long or has control characters. */
export function cleanAuthorName(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const name = v.trim()
  if (name.length === 0 || name.length > MAX_AUTHOR_NAME || hasControlChar(name)) return null
  return name
}

/**
 * Editor write. A new profile is always yours. An existing one keeps its ownership from disk,
 * and a foreign one also keeps its name and details; its controls are saved as sent.
 */
export function mergeForEditor(incoming: K2PProfile, stored: K2PProfile | null, myAuthorId: string): K2PProfile {
  if (!stored) {
    return { ...incoming, metadata: { ...incoming.metadata, authorId: myAuthorId, shareId: '', imported: false } }
  }
  const disk = stored.metadata
  const metadata: ProfileMetadata = {
    ...incoming.metadata,
    authorId: disk.authorId ?? '',
    shareId: disk.shareId ?? '',
    imported: disk.imported === true
  }
  if (isForeign(disk, myAuthorId)) {
    const locked = metadata as unknown as Record<string, unknown>
    for (const key of LOCKED_FIELDS) locked[key] = structuredClone(disk[key])
  }
  return { ...incoming, metadata }
}

/** Why a profile cannot be exported, or null when it can. */
export function exportRejection(
  profile: K2PProfile,
  myAuthorId: string,
  factory: boolean
): Extract<ProfileTransferFailure, 'factory' | 'foreign'> | null {
  if (factory) return 'factory'
  if (isForeign(profile.metadata, myAuthorId)) return 'foreign'
  return null
}

/**
 * Export write. The local copy gets your authorId and, the first time, a shareId that it keeps
 * for every later export. The file also carries the author name chosen for this export.
 */
export function stampForExport(
  stored: K2PProfile,
  myAuthorId: string,
  authorName: string,
  newShareId: () => string = randomUUID
): { local: K2PProfile; file: K2PProfile; changed: boolean } {
  const disk = stored.metadata
  const shareId = isUuidV4(disk.shareId) ? disk.shareId : newShareId()
  const changed = disk.authorId !== myAuthorId || disk.shareId !== shareId || disk.imported !== false
  const local: K2PProfile = { ...stored, metadata: { ...disk, authorId: myAuthorId, shareId, imported: false } }
  const file: K2PProfile = { ...local, metadata: { ...local.metadata, author: authorName } }
  return { local, file, changed }
}

/** A file without an authorId and a shareId cannot be imported: it would arrive unlocked. */
export function importRejection(profile: K2PProfile): Extract<ProfileTransferFailure, 'no-author'> | null {
  const meta = profile.metadata
  return isUuidV4(meta.authorId) && isUuidV4(meta.shareId) ? null : 'no-author'
}

/** Whether a shareId is already among the live profiles or in the trash. */
export function shareIdClash(
  shareId: string | undefined,
  live: ProfileMetadata[],
  trashed: ProfileMetadata[]
): Extract<ProfileTransferFailure, 'duplicate' | 'duplicate-trash'> | null {
  if (!isUuidV4(shareId)) return null
  if (live.some((m) => m.shareId === shareId)) return 'duplicate'
  if (trashed.some((m) => m.shareId === shareId)) return 'duplicate-trash'
  return null
}

/** Import write. Keeps the file's authorId and shareId; never goes through the new-profile branch of mergeForEditor. */
export function prepareImport(fromFile: K2PProfile, myAuthorId: string): K2PProfile {
  const meta = fromFile.metadata
  return {
    ...fromFile,
    metadata: {
      ...meta,
      id: '',
      createdAt: '',
      updatedAt: '',
      authorId: meta.authorId,
      shareId: meta.shareId,
      imported: meta.authorId !== myAuthorId
    }
  }
}

/** How many keys a profile assigns: buttons, D-Pad, both sticks and both triggers. */
export function assignedKeyCount(profile: K2PProfile): number {
  const { mapping, sticks, triggers } = profile
  const dirs = (s: { up: number; down: number; left: number; right: number }): number[] => [s.up, s.down, s.left, s.right]
  const codes = [
    ...mapping.buttons.map((b) => b.vkCode),
    ...dirs(mapping.dpad),
    ...dirs(sticks.left),
    ...dirs(sticks.right),
    triggers.left.vkCode,
    triggers.right.vkCode
  ]
  return codes.filter((vk) => vk > 0).length
}

/** The one import waiting for confirmation. A new one replaces it; taking it is synchronous, so two confirms cannot both win. */
export class PendingImport {
  private entry: { token: string; profile: K2PProfile; expires: number } | null = null

  put(profile: K2PProfile, now: number): string {
    const token = randomUUID()
    this.entry = { token, profile, expires: now + IMPORT_TOKEN_TTL_MS }
    return token
  }

  /** Returns the profile and forgets it, or null when the token is unknown, replaced or expired. */
  take(token: unknown, now: number): K2PProfile | null {
    const entry = this.entry
    if (!entry || typeof token !== 'string' || token !== entry.token) return null
    this.entry = null
    return now <= entry.expires ? entry.profile : null
  }

  cancel(token: unknown): void {
    if (this.entry && this.entry.token === token) this.entry = null
  }
}
