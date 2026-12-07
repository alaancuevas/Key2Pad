import { EventEmitter } from 'node:events'
import { IPC_CHANNELS, type IPCChannel } from '../src/shared/types'

type Api = { on: (channel: IPCChannel, callback: (...args: unknown[]) => void) => () => void }

const ipcRenderer = new EventEmitter()
let exposed: Api | null = null

jest.mock(
  'electron',
  () => ({
    ipcRenderer,
    contextBridge: {
      exposeInMainWorld: (_key: string, api: Api) => {
        exposed = api
      }
    }
  }),
  { virtual: true }
)

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('../src/preload/index')

const channel = IPC_CHANNELS.KEYBOARD_EVENT as IPCChannel
const api = (): Api => {
  if (!exposed) throw new Error('preload did not expose its API')
  return exposed
}

afterEach(() => ipcRenderer.removeAllListeners())

describe('preload on()', () => {
  it('returns an unsubscribe that removes exactly what it registered', () => {
    const unsubscribe = api().on(channel, () => {})
    expect(ipcRenderer.listenerCount(channel)).toBe(1)
    expect(unsubscribe()).toBeUndefined()
    expect(ipcRenderer.listenerCount(channel)).toBe(0)
  })

  it('removes the listener even when the callback crossing the bridge is a new object each call', () => {
    // contextBridge gives the preload a fresh proxy of the renderer's function on every call.
    const original = jest.fn()
    const unsubscribe = api().on(channel, (...args) => original(...args))
    ipcRenderer.emit(channel, {}, { vkCode: 0x41 })
    unsubscribe()
    ipcRenderer.emit(channel, {}, { vkCode: 0x42 })
    expect(original).toHaveBeenCalledTimes(1)
    expect(original).toHaveBeenCalledWith({ vkCode: 0x41 })
  })

  it('tolerates calling the unsubscribe twice', () => {
    const unsubscribe = api().on(channel, () => {})
    unsubscribe()
    expect(() => unsubscribe()).not.toThrow()
    expect(ipcRenderer.listenerCount(channel)).toBe(0)
  })

  it('keeps two registrations of the same callback apart', () => {
    const callback = jest.fn()
    const first = api().on(channel, callback)
    const second = api().on(channel, callback)
    expect(ipcRenderer.listenerCount(channel)).toBe(2)
    first()
    ipcRenderer.emit(channel, {}, 'x')
    expect(callback).toHaveBeenCalledTimes(1)
    second()
    expect(ipcRenderer.listenerCount(channel)).toBe(0)
  })

  it('still refuses a channel outside the list', () => {
    expect(() => api().on('not:a-channel' as IPCChannel, () => {})).toThrow('Unauthorized IPC channel')
    expect(ipcRenderer.eventNames()).toHaveLength(0)
  })
})
