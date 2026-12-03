import { BrowserWindow, screen } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { IPC_CHANNELS } from '@shared/types'
import type { GamepadState } from '@shared/types'

export type OverlayMode = 'pill' | 'gamepad'

let overlayWindow: BrowserWindow | null = null
let pollInterval: ReturnType<typeof setInterval> | null = null
let overlayEnabled = true
let overlayMode: OverlayMode = 'pill'
// Last pipeline status, resent to the overlay once it loads.
let currentPipelineStatus = 'stopped'

const MODE_DIMS: Record<OverlayMode, { width: number; height: number }> = {
  pill:    { width: 380, height: 56 },
  // Same size as the gamepad SVG viewBox (340x220).
  gamepad: { width: 340, height: 220 }
}

type GamepadStateGetter = () => GamepadState

export function isOverlayEnabled(): boolean {
  return overlayEnabled
}

export function setOverlayEnabled(enabled: boolean): void {
  overlayEnabled = enabled
}

export function getOverlayMode(): OverlayMode {
  return overlayMode
}

export function setOverlayMode(mode: OverlayMode): void {
  overlayMode = mode
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    const dims = MODE_DIMS[mode]
    const display = screen.getPrimaryDisplay()
    overlayWindow.setBounds({
      width:  dims.width,
      height: dims.height,
      x: display.workArea.x + display.workArea.width  - dims.width  - 20,
      y: display.workArea.y + display.workArea.height - dims.height - 20
    })
    if (!overlayWindow.webContents.isLoading()) {
      overlayWindow.webContents.send(IPC_CHANNELS.OVERLAY_MODE, mode)
    }
  }
}

export function createOverlayWindow(): BrowserWindow {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show()
    return overlayWindow
  }

  const display = screen.getPrimaryDisplay()
  const dims = MODE_DIMS[overlayMode]
  const overlayWidth = dims.width
  const overlayHeight = dims.height
  const x = display.workArea.x + display.workArea.width - overlayWidth - 20
  const y = display.workArea.y + display.workArea.height - overlayHeight - 20

  overlayWindow = new BrowserWindow({
    width: overlayWidth,
    height: overlayHeight,
    x,
    y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: false,
    hasShadow: false,
    webPreferences: {
      preload: join(__dirname, '../preload/overlay.js'),
      // Closed outside development: the profile locks only hold in the app as published.
      devTools: is.dev,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  overlayWindow.setIgnoreMouseEvents(true)
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    overlayWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/overlay.html`)
  } else {
    overlayWindow.loadFile(join(__dirname, '../renderer/overlay.html'))
  }

  // Send the current status and mode once the renderer has mounted its listeners.
  overlayWindow.webContents.on('did-finish-load', () => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.webContents.send(IPC_CHANNELS.OVERLAY_MODE, overlayMode)
      overlayWindow.webContents.send(IPC_CHANNELS.OVERLAY_STATE, currentPipelineStatus)
    }
  })

  overlayWindow.on('closed', () => {
    overlayWindow = null
    stopPolling()
  })

  return overlayWindow
}

export function getOverlayWindow(): BrowserWindow | null {
  if (overlayWindow && !overlayWindow.isDestroyed()) return overlayWindow
  return null
}

export function toggleOverlayWindow(): boolean {
  if (overlayEnabled) {
    overlayEnabled = false
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.hide()
    }
    return false
  } else {
    overlayEnabled = true
    // Create the overlay if it does not exist yet (the pipeline may have started while it was disabled).
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      createOverlayWindow()
    } else {
      overlayWindow.show()
    }
    return true
  }
}

export function destroyOverlayWindow(): void {
  stopPolling()
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.destroy()
    overlayWindow = null
  }
}

export function startPolling(getState: GamepadStateGetter): void {
  stopPolling()
  pollInterval = setInterval(() => {
    if (!overlayEnabled) return
    const win = getOverlayWindow()
    if (!win || win.isDestroyed()) return
    const state = getState()
    win.webContents.send(IPC_CHANNELS.OVERLAY_GAMEPAD_STATE, state)
  }, 16) // ~60fps
}

export function stopPolling(): void {
  if (pollInterval) {
    clearInterval(pollInterval)
    pollInterval = null
  }
}

export function sendOverlayStatus(status: string): void {
  currentPipelineStatus = status
  const win = getOverlayWindow()
  if (!win || win.isDestroyed()) return
  // If the content has not loaded yet, did-finish-load sends it later.
  if (win.webContents.isLoading()) return
  win.webContents.send(IPC_CHANNELS.OVERLAY_STATE, status)
}
