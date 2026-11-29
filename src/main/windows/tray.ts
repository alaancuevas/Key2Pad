/**
 * System tray: shows the pipeline status through the icon color.
 * Context menu: show the window, quit.
 */

import { app, Tray, Menu, nativeImage, type BrowserWindow } from 'electron'

let tray: Tray | null = null

function createTrayIcon(color: string): Electron.NativeImage {
  const size = 16
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="8" cy="8" r="6" fill="${color}"/></svg>`
  const base64 = Buffer.from(svg).toString('base64')
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${base64}`)
}

export function createTray(mainWindow: BrowserWindow): Tray {
  const icon = createTrayIcon('#6B6B80') // gray = stopped
  tray = new Tray(icon)
  tray.setToolTip('Key2Pad: Stopped')

  updateTrayMenu(mainWindow)

  tray.on('double-click', () => {
    mainWindow.show()
    mainWindow.focus()
  })

  return tray
}

export function updateTrayStatus(status: 'running' | 'paused' | 'stopped'): void {
  if (!tray) return

  const colors = {
    running: '#00E676',
    paused: '#FFD600',
    stopped: '#6B6B80'
  }

  const labels = {
    running: 'Key2Pad: Active',
    paused: 'Key2Pad: Paused',
    stopped: 'Key2Pad: Stopped'
  }

  tray.setImage(createTrayIcon(colors[status]))
  tray.setToolTip(labels[status])
}

function updateTrayMenu(mainWindow: BrowserWindow): void {
  if (!tray) return

  const menu = Menu.buildFromTemplate([
    {
      label: 'Show Key2Pad',
      click: () => {
        mainWindow.show()
        mainWindow.focus()
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit()
      }
    }
  ])

  tray.setContextMenu(menu)
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
