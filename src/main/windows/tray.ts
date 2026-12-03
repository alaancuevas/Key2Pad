/**
 * System tray: the Key2Pad key with a status dot (gray stopped, green running, yellow paused).
 * Context menu: show the window, quit. Labels follow the app language.
 */

import { app, Tray, Menu, nativeImage, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { ConfigManager } from '../services/config-manager'

export type TrayStatus = 'running' | 'paused' | 'stopped'

let tray: Tray | null = null
let shownStatus: TrayStatus | null = null
const images = new Map<TrayStatus, Electron.NativeImage>()

// The key without a dot, 32 px PNG: used when an .ico is missing or unreadable, so the tray is never blank.
const FALLBACK_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAACxLAAAsSwGlPZapAAACUklEQVRYhe1Wz0vbYBjOSf+EpijbYV7sPyDC0nzrQcXNo/cpJDpYPezHWdhFD4pNtKLgYScF/ReUaTa2CrLqBJO2B8tQtKIFiW2Pr7yRziT9vjbt+NwOvvAQvuT9nvfJ+7xfiCA8xv8Y2kC2XSfmhCabKU22bjRiQUvAvQ6HGUfOQMVnY5mOhGzut1yUCTON3A3fPMGl+L2Iup3Qse3cit8hIR+9ZQpIyOYudwHE+sEWQCzbvyHZn4VtvQDfli+ca7I/wySfepkDslKEZ1tl54prigCbPQOkltRIFsAdOwsFavG5mAVPjAoIp/AHT79WnPv+3KYEpD5fegTgmpb3fjTvKV7Fx9f5hxHwYYQl4Lg5AUmX54jfeyWPAFxXn7lnAluNLfdYYLRggeHzvFG4Z6I6hF2bJXixUoTpwSy1W3UFpHwtbxQsS5aHcpDeKMLJQRl+rhdhaSgXTMDOQpMdmK89FXrMgnOz4snDNd4PMAMZx4a91SsHp4dlDxGuq88wj/ZdWBvLU8WuKXl+p0BzC1DpAlaV44cRoFMsODsKaIHmg38maJ7TgEOHw3eyX7obwlf3J4IpYDZ6WEPkngmW581gRvrFFjDZs/1X5EEw2fOFLWCke5G7AKzBFEDC4/anXoNbceQm4fFrpoCoqOz2db5zEnkUR25JVNk/JM9DajwqqkDCb5xWoV+0wQwK3IscyIWcyC2FFPYv2UBXvF0KqWlM5AHkjkSG24R6Eesc6+AhAjmRWwgSkchwG7YK/ZJExW65qKjYkqh8R66Gb/4Ywj+KW+p5C1yxNduhAAAAAElFTkSuQmCC'

type TrayLabels = Record<TrayStatus | 'show' | 'quit', string>

const LABELS: Record<'es' | 'en', TrayLabels> = {
  es: { running: 'Key2Pad: activo', paused: 'Key2Pad: en pausa', stopped: 'Key2Pad: detenido', show: 'Mostrar Key2Pad', quit: 'Salir' },
  en: { running: 'Key2Pad: active', paused: 'Key2Pad: paused', stopped: 'Key2Pad: stopped', show: 'Show Key2Pad', quit: 'Quit' }
}

function labels(): TrayLabels {
  return ConfigManager.instance?.getConfig().language === 'en' ? LABELS.en : LABELS.es
}

/** Folder of the tray .ico files: next to the app when packaged, resources/tray in development. */
function trayDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'tray') : join(app.getAppPath(), 'resources', 'tray')
}

function loadImage(status: TrayStatus): Electron.NativeImage {
  const cached = images.get(status)
  if (cached) return cached
  let image = nativeImage.createFromPath(join(trayDir(), `${status}.ico`))
  if (image.isEmpty()) {
    console.error(`[TRAY] ${status}.ico could not be loaded; using the built-in fallback`)
    image = nativeImage.createFromBuffer(Buffer.from(FALLBACK_PNG_BASE64, 'base64'))
  }
  images.set(status, image)
  return image
}

export function createTray(mainWindow: BrowserWindow): Tray {
  tray = new Tray(loadImage('stopped'))
  shownStatus = 'stopped'
  tray.setToolTip(labels().stopped)
  updateTrayMenu(mainWindow)

  tray.on('double-click', () => {
    mainWindow.show()
    mainWindow.focus()
  })

  return tray
}

/** Changes the icon and tooltip only when the status really changes. */
export function updateTrayStatus(status: TrayStatus): void {
  if (!tray || status === shownStatus) return
  tray.setImage(loadImage(status))
  tray.setToolTip(labels()[status])
  shownStatus = status
}

function updateTrayMenu(mainWindow: BrowserWindow): void {
  if (!tray) return
  const text = labels()
  const menu = Menu.buildFromTemplate([
    {
      label: text.show,
      click: () => {
        mainWindow.show()
        mainWindow.focus()
      }
    },
    { type: 'separator' },
    {
      label: text.quit,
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
  shownStatus = null
  images.clear()
}
