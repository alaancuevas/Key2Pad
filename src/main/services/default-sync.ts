/**
 * Factory profile bookkeeping, kept free of Electron and the native addon so it can be tested.
 */

import type { K2PProfile } from '@shared/types'
import { DEFAULT_PROFILES } from './default-profiles'

const FACTORY_IDS = new Set(DEFAULT_PROFILES.map((p) => p.metadata.id))

/** A factory profile is one the app ships, not one whose id merely looks like it. */
export function isFactoryId(id: string): boolean {
  return FACTORY_IDS.has(id)
}

/** A fresh copy of a shipped profile, so callers never mutate the constants. */
export function factoryCopy(id: string): K2PProfile | null {
  const original = DEFAULT_PROFILES.find((p) => p.metadata.id === id)
  return original ? structuredClone(original) : null
}

export interface DefaultSyncStore {
  isLive(id: string): Promise<boolean>
  /** True when profiles/ holds a file for the id, loaded or not. */
  hasFile(id: string): Promise<boolean>
  trashIds(): Promise<Set<string>>
  install(profile: K2PProfile): Promise<{ valid: boolean; errors: string[] }>
}

/**
 * Installs the factory profiles that are missing. A profile in the trash or purged for good is
 * not missing, and an existing profile is never rewritten. Returns the ids it installed.
 */
export async function installMissingDefaults(
  store: DefaultSyncStore,
  purgedIds: readonly string[],
  defaults: readonly K2PProfile[] = DEFAULT_PROFILES
): Promise<string[]> {
  const trashed = await store.trashIds()
  const purged = new Set(purgedIds)
  const installed: string[] = []
  for (const profile of defaults) {
    const id = profile.metadata.id
    if (purged.has(id) || trashed.has(id) || (await store.isLive(id))) continue
    // A file that failed to load (an older or edited profile the validator now rejects) is the user's: keep it.
    if (await store.hasFile(id)) {
      console.error(`[PROFILES] Default profile ${id} has a file that could not be loaded; it is left as it is`)
      continue
    }
    const res = await store.install(structuredClone(profile))
    if (res.valid) {
      installed.push(id)
    } else {
      console.error(`[PROFILES] Default profile ${id} failed validation:`, res.errors.join(', '))
    }
  }
  return installed
}

/** Removes an id from a string list stored in the config; returns the new list. */
export function withoutId(list: unknown, id: string): string[] {
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x !== id) : []
}

/** Adds an id to a string list stored in the config; returns the new list. */
export function withId(list: unknown, id: string): string[] {
  const clean = withoutId(list, id)
  clean.push(id)
  return clean
}
