import { contextBridge, ipcRenderer } from 'electron'
import type { GamepadState, OverlayConfig } from '@shared/types'

// Channels are inlined instead of imported: Rollup would move shared code into chunks/,
// which a sandboxed Electron preload cannot resolve.
const CH_OVERLAY_GAMEPAD_STATE = 'overlay:gamepad-state'
const CH_OVERLAY_CONFIG        = 'overlay:config'
const CH_OVERLAY_STATE         = 'overlay:state'
const CH_OVERLAY_MODE          = 'overlay:mode'

const overlayApi = {
  // Each listener returns a cleanup function.
  onGamepadState: (callback: (state: GamepadState) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: GamepadState): void =>
      callback(state)
    ipcRenderer.on(CH_OVERLAY_GAMEPAD_STATE, handler)
    return () => ipcRenderer.removeListener(CH_OVERLAY_GAMEPAD_STATE, handler)
  },
  onConfig: (callback: (config: OverlayConfig) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, config: OverlayConfig): void =>
      callback(config)
    ipcRenderer.on(CH_OVERLAY_CONFIG, handler)
    return () => ipcRenderer.removeListener(CH_OVERLAY_CONFIG, handler)
  },
  onPipelineStatus: (callback: (status: string) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: string): void =>
      callback(status)
    ipcRenderer.on(CH_OVERLAY_STATE, handler)
    return () => ipcRenderer.removeListener(CH_OVERLAY_STATE, handler)
  },
  onMode: (callback: (mode: 'pill' | 'gamepad') => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, mode: 'pill' | 'gamepad'): void =>
      callback(mode)
    ipcRenderer.on(CH_OVERLAY_MODE, handler)
    return () => ipcRenderer.removeListener(CH_OVERLAY_MODE, handler)
  }
}

export type OverlayAPI = typeof overlayApi

contextBridge.exposeInMainWorld('overlay', overlayApi)
