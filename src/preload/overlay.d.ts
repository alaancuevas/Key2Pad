import type { OverlayAPI } from './overlay'

declare global {
  interface Window {
    overlay: OverlayAPI
  }
}
