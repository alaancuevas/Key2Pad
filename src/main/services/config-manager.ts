import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { promises as fsPromises } from 'fs'

interface AppConfig {
  wizardCompleted: boolean
  overlayEnabled: boolean
  overlayMode: 'pill' | 'gamepad'
  suppressMappedKeys: boolean
  hotkeyVk: number
  eulaAcceptedVersion: string | null
  eulaAcceptedAt: string | null
  antiCheatWarningDismissed: boolean
  language: 'es' | 'en'
  updateChecksEnabled: boolean
  selectedKeyboardPath: string | null
  selectedKeyboardName: string | null
  selectedKeyboardInstancePaths: string[]
  mkPromptDismissed: boolean
  [key: string]: unknown
}

const DEFAULT_CONFIG: AppConfig = {
  wizardCompleted: false,
  overlayEnabled: true,
  overlayMode: 'pill',
  suppressMappedKeys: true,
  hotkeyVk: 0x7b,
  eulaAcceptedVersion: null,
  eulaAcceptedAt: null,
  antiCheatWarningDismissed: false,
  language: 'es',
  updateChecksEnabled: true,
  selectedKeyboardPath: null,
  selectedKeyboardName: null,
  selectedKeyboardInstancePaths: [],
  mkPromptDismissed: false
}

export class ConfigManager {
  // Singleton: `new ConfigManager()` from any caller returns same instance.
  // Required because handlers.ts and index.ts both instantiate independently
  // but must share cache + save queue to avoid concurrent disk writes.
  private static _instance: ConfigManager | null = null
  static get instance(): ConfigManager | null {
    return ConfigManager._instance
  }

  private configPath!: string
  private cache: AppConfig | null = null
  private savePromise: Promise<void> | null = null
  private pendingSave: boolean = false
  private initPromise: Promise<void> | null = null

  constructor() {
    if (ConfigManager._instance) {
      return ConfigManager._instance
    }
    const configDir = join(app.getPath('userData'))
    if (!existsSync(configDir)) {
      mkdirSync(configDir, { recursive: true })
    }
    this.configPath = join(configDir, 'config.json')
    ConfigManager._instance = this
  }

  async init(): Promise<void> {
    if (this.cache) return
    if (this.initPromise) return this.initPromise
    this.initPromise = (async () => {
      try {
        const raw = await fsPromises.readFile(this.configPath, 'utf-8')
        this.cache = { ...DEFAULT_CONFIG, ...JSON.parse(raw) }
      } catch (err: unknown) {
        const code = (err as NodeJS.ErrnoException)?.code
        if (code === 'ENOENT') {
          this.cache = { ...DEFAULT_CONFIG }
          this.queueSave()
        } else {
          // Corrupted JSON or read error: reset to defaults in memory.
          console.error('[ConfigManager] init load error, using defaults:', err)
          this.cache = { ...DEFAULT_CONFIG }
        }
      }
    })()
    return this.initPromise
  }

  getConfig(): AppConfig {
    if (!this.cache) {
      // init() was not awaited: fall back to in-memory defaults so getters never crash.
      this.cache = { ...DEFAULT_CONFIG }
    }
    return this.cache
  }

  /** Removes keys from the stored config. Returns true if any was present. */
  removeKeys(keys: string[]): boolean {
    const current = this.getConfig()
    let removed = false
    for (const key of keys) {
      if (key in current) {
        delete current[key]
        removed = true
      }
    }
    if (removed) this.queueSave()
    return removed
  }

  updateConfig(partial: Partial<AppConfig>): void {
    const current = this.getConfig()
    Object.assign(current, partial)
    this.queueSave()
  }

  private queueSave(): void {
    if (this.savePromise) {
      this.pendingSave = true
      return
    }
    this.savePromise = (async () => {
      do {
        this.pendingSave = false
        try {
          const tmpPath = this.configPath + '.tmp'
          const payload = JSON.stringify(this.cache, null, 2)
          await fsPromises.writeFile(tmpPath, payload, 'utf-8')
          await fsPromises.rename(tmpPath, this.configPath)
        } catch (e) {
          console.error('[ConfigManager] I/O Error writing config:', e)
        }
      } while (this.pendingSave)
    })().finally(() => {
      this.savePromise = null
    })
  }

  async gracefulShutdown(): Promise<void> {
    if (this.savePromise) {
      try {
        await this.savePromise
      } catch (e) {
        console.error('[ConfigManager] gracefulShutdown flush error:', e)
      }
    }
  }

  get<K extends keyof AppConfig>(key: K): AppConfig[K]
  get(key: string): unknown
  get(key: string): unknown {
    return this.getConfig()[key] ?? null
  }

  set<K extends keyof AppConfig>(key: K, value: AppConfig[K]): void
  set(key: string, value: unknown): void
  set(key: string, value: unknown): void {
    this.updateConfig({ [key]: value } as Partial<AppConfig>)
  }
}
