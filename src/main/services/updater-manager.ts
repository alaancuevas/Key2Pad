import { app, BrowserWindow } from 'electron'
import type { UpdateState } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'
import type { ConfigManager } from './config-manager'

type AutoUpdater = typeof import('electron-updater').autoUpdater

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export class UpdaterManager {
  private win: BrowserWindow | null = null
  private autoUpdater: AutoUpdater | null = null
  private state: UpdateState
  private checkTimer: ReturnType<typeof setInterval> | null = null
  private config: ConfigManager

  constructor(config: ConfigManager) {
    this.config = config
    this.state = {
      phase: 'idle',
      currentVersion: app.getVersion(),
      newVersion: null,
      releaseNotes: null,
      downloadProgress: null,
      error: null,
      lastCheckAt: (config.get('lastUpdateCheck') as string | null) ?? null
    }
  }

  init(win: BrowserWindow): void {
    this.win = win
    if (!app.isPackaged) {
      // electron-updater does not run in development: stay idle but still expose the state.
      return
    }
    try {
      const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
      this.autoUpdater = autoUpdater
      autoUpdater.autoDownload = false
      autoUpdater.autoInstallOnAppQuit = false

      autoUpdater.on('checking-for-update', () => {
        this.update({ phase: 'checking', error: null })
      })
      autoUpdater.on('update-available', (info) => {
        this.update({
          phase: 'available',
          newVersion: info.version,
          releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : null,
          error: null
        })
      })
      autoUpdater.on('update-not-available', () => {
        this.update({ phase: 'not-available', newVersion: null })
      })
      autoUpdater.on('download-progress', (p) => {
        this.update({ phase: 'downloading', downloadProgress: Math.round(p.percent) })
      })
      autoUpdater.on('update-downloaded', (info) => {
        this.update({
          phase: 'downloaded',
          newVersion: info.version,
          downloadProgress: 100
        })
      })
      autoUpdater.on('error', (err) => {
        this.handleError(err)
      })

      this.scheduleChecks()
    } catch (err) {
      console.error('[UPDATER] Failed to initialize electron-updater:', err)
    }
  }

  private scheduleChecks(): void {
    // First check 30s after launch, so it does not slow startup.
    setTimeout(() => this.autoCheck().catch(() => {}), 30_000)
    if (this.checkTimer) clearInterval(this.checkTimer)
    this.checkTimer = setInterval(() => {
      this.autoCheck().catch(() => {})
    }, CHECK_INTERVAL_MS)
  }

  private async autoCheck(): Promise<void> {
    if (this.config.get('updateChecksEnabled') === false) return
    await this.checkForUpdates()
  }

  async checkForUpdates(): Promise<UpdateState> {
    if (!this.autoUpdater) {
      this.update({ phase: 'not-available' })
      return this.state
    }
    try {
      this.config.set('lastUpdateCheck', new Date().toISOString())
      this.update({ lastCheckAt: this.config.get('lastUpdateCheck') as string })
      await this.autoUpdater.checkForUpdates()
    } catch (err) {
      this.handleError(err)
    }
    return this.state
  }

  async downloadUpdate(): Promise<void> {
    if (!this.autoUpdater) return
    if (this.state.phase !== 'available') return
    try {
      this.update({ phase: 'downloading', downloadProgress: 0 })
      await this.autoUpdater.downloadUpdate()
    } catch (err) {
      this.handleError(err)
    }
  }

  installUpdate(): void {
    if (!this.autoUpdater) return
    if (this.state.phase !== 'downloaded') return
    // quitAndInstall(false, true): show the installer, then relaunch the app.
    this.autoUpdater.quitAndInstall(false, true)
  }

  getState(): UpdateState {
    return { ...this.state }
  }

  destroy(): void {
    if (this.checkTimer) clearInterval(this.checkTimer)
    this.checkTimer = null
    this.win = null
  }

  private handleError(err: unknown): void {
    const rawMsg = err instanceof Error ? err.message : String(err)
    console.error('[UPDATER] Error occurred:', err)
    const safeErrorMsg = rawMsg.length > 1024 ? rawMsg.slice(0, 1024) + '...' : rawMsg
    this.update({ phase: 'error', error: safeErrorMsg })
  }

  private update(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.win?.webContents.send(IPC_CHANNELS.UPDATE_STATUS, this.state)
  }
}
