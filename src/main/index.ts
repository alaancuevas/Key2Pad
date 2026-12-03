import { app, BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { electronApp, is } from '@electron-toolkit/utils'
import {
  registerIPCHandlers,
  initProfileManager,
  stopPipelineIfRunning,
  attachUpdaterToWindow,
  destroyUpdater
} from './ipc/handlers'
import { createTray, destroyTray } from './windows/tray'
import { destroyOverlayWindow } from './windows/overlay'
import { ConfigManager } from './services/config-manager'
import { cleanLegacyData } from './services/legacy-cleanup'
import { setTrustedWindow, isForeignNavigation } from './ipc/sender-guard'
import { isAllowedExternalUrl } from './services/external-links'

let isShuttingDown = false

let mainWindow: BrowserWindow | null = null

// Single instance: a second launch focuses the running window and exits.
if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
})

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 820,
    minWidth: 700,
    minHeight: 720,
    show: false,
    title: 'Key2Pad',
    frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0D0D0D',
      symbolColor: '#a8a4a2',
      height: 40
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Closed outside development: the profile locks only hold in the app as published.
      devTools: is.dev,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
    mainWindow?.focus()
  })

  // Fallback in case ready-to-show does not fire within 4s.
  const showFallback = setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show()
      mainWindow.focus()
    }
  }, 4000)

  mainWindow.webContents.once('did-finish-load', () => {
    clearTimeout(showFallback)
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show()
      mainWindow.focus()
    }
  })

  mainWindow.webContents.once('did-fail-load', () => {
    clearTimeout(showFallback)
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show()
      mainWindow.focus()
    }
  })

  // Closing asks for confirmation through an in-app modal instead of a native dialog.
  mainWindow.on('close', (event) => {
    const isQuitting = (app as typeof app & { isQuitting?: boolean }).isQuitting
    if (isQuitting) return // Already confirmed or triggered by app.quit()

    event.preventDefault()
    mainWindow!.webContents.send('app:confirm-close')
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (isAllowedExternalUrl(details.url)) {
      shell.openExternal(details.url).catch((err) => console.error('[LINKS] openExternal failed:', err))
    } else {
      console.warn('[SECURITY] Blocked a link outside github.com and ko-fi.com')
    }
    return { action: 'deny' }
  })

  // The page the app loads is the only one allowed to call the profile-writing IPC channels.
  const win = mainWindow
  win.webContents.once('did-finish-load', () => {
    setTrustedWindow({
      getMainFrame: () => (win.isDestroyed() ? null : win.webContents.mainFrame),
      url: win.webContents.mainFrame.url
    })
  })
  const blockForeignNavigation = (event: Electron.Event & { url: string }): void => {
    if (isForeignNavigation(event.url)) {
      console.warn(`[SECURITY] Blocked navigation to ${event.url}`)
      event.preventDefault()
    }
  }
  win.webContents.on('will-navigate', blockForeignNavigation)
  win.webContents.on('will-frame-navigate', blockForeignNavigation)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

process.on('uncaughtException', (err) => {
  console.error('[MAIN] Uncaught exception:', err)
  // Show the window if it is still hidden so the user is not left without one.
  if (mainWindow && !mainWindow.isVisible()) {
    mainWindow.show()
    mainWindow.focus()
  }
})

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.key2pad.app')

  app.on('browser-window-created', (_, window) => {
    // The pause key is filtered in the renderer (usePauseKey), where the VK code is known.
    window.webContents.on('before-input-event', (_event, input) => {
      if (!is.dev && input.code === 'KeyR' && (input.control || input.meta)) {
        _event.preventDefault()
      }
    })
  })

  // The config must finish loading before any consumer reads it.
  const configManager = new ConfigManager()
  await configManager.init()
  await cleanLegacyData(configManager)

  // Load profiles from disk before any IPC handler can be invoked.
  // registerIPCHandlers reuses this instance instead of loading again.
  await initProfileManager()

  await registerIPCHandlers()
  createMainWindow()

  if (mainWindow) {
    createTray(mainWindow)
    attachUpdaterToWindow(mainWindow)
  }
})

app.on('before-quit', (event) => {
  if (isShuttingDown) return
  event.preventDefault()
  isShuttingDown = true
  ;(app as typeof app & { isQuitting: boolean }).isQuitting = true
  stopPipelineIfRunning()
  destroyOverlayWindow()
  destroyTray()
  destroyUpdater()
  ;(async () => {
    try {
      await ConfigManager.instance?.gracefulShutdown()
    } catch (err) {
      console.error('[MAIN] gracefulShutdown error:', err)
    } finally {
      app.quit()
    }
  })()
})

app.on('window-all-closed', () => {
  app.quit()
})
