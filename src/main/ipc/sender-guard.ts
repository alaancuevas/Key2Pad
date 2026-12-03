/**
 * Accepts IPC only from the main window's top frame showing the page the app loaded.
 * Kept free of Electron imports so it can be tested; the shapes match WebFrameMain.
 */

export interface FrameLike {
  url: string
  processId?: number
  routingId?: number
  detached?: boolean
  isDestroyed?: () => boolean
}

export interface TrustedWindow {
  /** Read at check time: the main window may reload and get a new top frame. */
  getMainFrame: () => FrameLike | null
  url: string
}

let trusted: TrustedWindow | null = null

/** Called when the main window is created, with the exact URL it is given. */
export function setTrustedWindow(window: TrustedWindow | null): void {
  trusted = window
}

function sameFrame(a: FrameLike, b: FrameLike): boolean {
  if (a === b) return true
  return (
    typeof a.processId === 'number' &&
    typeof a.routingId === 'number' &&
    a.processId === b.processId &&
    a.routingId === b.routingId
  )
}

/**
 * Must be called before any await in the handler: senderFrame can be swapped or detached
 * while the handler waits.
 */
export function isTrustedSender(frame: FrameLike | null | undefined, target: TrustedWindow | null = trusted): boolean {
  if (!frame || !target) return false
  if (frame.detached) return false
  if (typeof frame.isDestroyed === 'function' && frame.isDestroyed()) return false
  const mainFrame = target.getMainFrame()
  if (!mainFrame || !sameFrame(frame, mainFrame)) return false
  return frame.url === target.url
}

/** True when a navigation would leave the page the app loaded. */
export function isForeignNavigation(url: string, target: TrustedWindow | null = trusted): boolean {
  return !target || url !== target.url
}
