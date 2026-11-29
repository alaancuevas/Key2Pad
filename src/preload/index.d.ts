import type { Key2PadAPI } from './index'

declare global {
  interface Window {
    key2pad: Key2PadAPI
  }
}
