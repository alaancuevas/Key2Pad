/**
 * One-time change of the trigger ramps that 2.1 stored but never applied. 2.2 applies them, and
 * a factory profile on disk is never rewritten by the default sync, so without this every
 * existing install would start ramping Rocket League's triggers at 150 ms. Kept free of Electron
 * so it can be tested.
 */

import type { K2PProfile } from '@shared/types'
import { factoryCopy } from './default-sync'

/** Value stored in the config once the migration finished without a failed write. */
export const RAMP_MIGRATION = 1

/** Factory profiles whose trigger ramp 2.2 turns off. Forza Horizon 5 keeps its 200 ms. */
const NO_TRIGGER_RAMP_IDS = new Set(['game-rocket-league'])

/**
 * The profile as 2.2 wants it, or null when it needs no change. An unmodified factory profile is
 * replaced by the shipped one (which also brings the new description), keeping its dates and
 * ids; a modified one only loses the trigger ramp.
 */
export function migrateRampProfile(profile: K2PProfile, modifiedIds: ReadonlySet<string>): K2PProfile | null {
  const id = profile.metadata.id
  if (!NO_TRIGGER_RAMP_IDS.has(id)) return null

  if (!modifiedIds.has(id)) {
    const fresh = factoryCopy(id)
    if (!fresh) return null
    const { createdAt, updatedAt, authorId, shareId } = profile.metadata
    fresh.metadata = { ...fresh.metadata, createdAt, updatedAt }
    if (authorId !== undefined) fresh.metadata.authorId = authorId
    if (shareId !== undefined) fresh.metadata.shareId = shareId
    return JSON.stringify(fresh) === JSON.stringify(profile) ? null : fresh
  }

  const { left, right } = profile.triggers
  if (left.rampTimeMs === 0 && right.rampTimeMs === 0) return null
  const changed = structuredClone(profile)
  changed.triggers.left.rampTimeMs = 0
  changed.triggers.right.rampTimeMs = 0
  return changed
}

export interface RampMigrationStore {
  /** Rewrites every live and trashed profile that fix changes, keeping dates; counts the results. */
  rewriteAll(fix: (profile: K2PProfile) => K2PProfile | null): Promise<{ rewritten: number; failed: number }>
}

export interface RampMigrationConfig {
  get(key: string): unknown
  set(key: string, value: unknown): void
}

/** Runs once: the mark is written only after a pass without failures, so a failed write retries. */
export async function runRampMigration(
  store: RampMigrationStore,
  config: RampMigrationConfig,
  modifiedIds: ReadonlySet<string>
): Promise<{ ran: boolean; rewritten: number; failed: number }> {
  if (config.get('rampMigration') === RAMP_MIGRATION) return { ran: false, rewritten: 0, failed: 0 }
  const { rewritten, failed } = await store.rewriteAll((p) => migrateRampProfile(p, modifiedIds))
  if (failed === 0) config.set('rampMigration', RAMP_MIGRATION)
  return { ran: true, rewritten, failed }
}
