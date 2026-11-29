/**
 * Key2Pad 1.x stored a license and an account session on disk. 2.x has
 * neither, so the leftovers are removed on startup. This is the only file
 * allowed to name them (see tests/no-paywall.test.ts).
 */

import { app } from 'electron'
import { join } from 'path'
import { promises as fsPromises } from 'fs'
import type { ConfigManager } from './config-manager'

const LEGACY_CONFIG_KEYS = [
  'activationCode',
  'activationEmail',
  'activationSaleId',
  'activationActivatedAt',
  'licenseUses'
]

const LEGACY_FILES = ['supabase-session.json', 'supabase-session.json.tmp']

const LEGACY_PROTOCOL = 'key2pad'

export async function cleanLegacyData(config: ConfigManager): Promise<void> {
  try {
    config.removeKeys(LEGACY_CONFIG_KEYS)
  } catch (err) {
    console.warn('[LEGACY] config cleanup failed:', err)
  }

  const userData = app.getPath('userData')
  for (const name of LEGACY_FILES) {
    try {
      await fsPromises.unlink(join(userData, name))
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        console.warn(`[LEGACY] could not remove ${name}:`, err)
      }
    }
  }

  try {
    app.removeAsDefaultProtocolClient(LEGACY_PROTOCOL)
  } catch (err) {
    console.warn('[LEGACY] protocol cleanup failed:', err)
  }
}
