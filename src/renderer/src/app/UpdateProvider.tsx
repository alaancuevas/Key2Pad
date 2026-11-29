import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { UpdateState, IPCChannel } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

interface UpdateContextValue {
  state: UpdateState | null
  version: string
}

const UpdateContext = createContext<UpdateContextValue | null>(null)

export function UpdateProvider({ children }: { children: ReactNode }): JSX.Element {
  const [state, setState] = useState<UpdateState | null>(null)
  const [version, setVersion] = useState<string>('')

  useEffect(() => {
    let cancelled = false
    window.key2pad.getAppVersion().then((v) => { if (!cancelled) setVersion(v) }).catch(() => {})
    window.key2pad.getUpdateState().then((s) => { if (!cancelled) setState(s) }).catch(() => {})

    const onStatus = (...args: unknown[]): void => setState(args[0] as UpdateState)
    window.key2pad.on(IPC_CHANNELS.UPDATE_STATUS as IPCChannel, onStatus)
    return () => {
      cancelled = true
      window.key2pad.off(IPC_CHANNELS.UPDATE_STATUS as IPCChannel, onStatus)
    }
  }, [])

  return (
    <UpdateContext.Provider value={{ state, version }}>
      {children}
    </UpdateContext.Provider>
  )
}

export function useUpdate(): UpdateContextValue {
  const ctx = useContext(UpdateContext)
  if (!ctx) throw new Error('useUpdate must be inside UpdateProvider')
  return ctx
}
