import { useEffect, useState } from 'react'
import { DEFAULT_PAUSE_VK } from '@shared/pause-key'

// The pause key the main process is using, shared by every screen that names it.
let current = DEFAULT_PAUSE_VK
let requested = false
const listeners = new Set<(vk: number) => void>()

/** Called after Settings changes the pause key, so every screen updates at once. */
export function publishPauseKey(vk: number): void {
  current = vk
  listeners.forEach((l) => l(vk))
}

export function usePauseKey(): number {
  const [vk, setVk] = useState(current)
  useEffect(() => {
    listeners.add(setVk)
    setVk(current)
    if (!requested) {
      requested = true
      window.key2pad
        .getPauseKey()
        .then(publishPauseKey)
        .catch(() => {
          requested = false
        })
    }
    return () => {
      listeners.delete(setVk)
    }
  }, [])
  return vk
}
