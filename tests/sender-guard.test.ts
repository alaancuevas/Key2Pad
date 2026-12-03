import { isTrustedSender, isForeignNavigation, type FrameLike, type TrustedWindow } from '../src/main/ipc/sender-guard'

const APP_URL = 'file:///C:/Program%20Files/Key2Pad/resources/app.asar/out/renderer/index.html'

function frame(overrides: Partial<FrameLike> = {}): FrameLike {
  return { url: APP_URL, processId: 4, routingId: 1, detached: false, isDestroyed: () => false, ...overrides }
}

describe('isTrustedSender', () => {
  const main = frame()
  const target: TrustedWindow = { getMainFrame: () => main, url: APP_URL }

  it('accepts the main frame showing the loaded page', () => {
    expect(isTrustedSender(main, target)).toBe(true)
  })

  it('rejects a missing frame', () => {
    expect(isTrustedSender(null, target)).toBe(false)
    expect(isTrustedSender(undefined, target)).toBe(false)
  })

  it('rejects a destroyed or detached frame', () => {
    expect(isTrustedSender(frame({ isDestroyed: () => true }), target)).toBe(false)
    expect(isTrustedSender(frame({ detached: true }), target)).toBe(false)
  })

  it('rejects a frame that is not the main one', () => {
    expect(isTrustedSender(frame({ routingId: 7 }), target)).toBe(false)
    expect(isTrustedSender(frame({ processId: 9 }), target)).toBe(false)
  })

  it('rejects the main frame once it shows another URL', () => {
    const moved = frame({ url: 'https://example.com/' })
    expect(isTrustedSender(moved, { getMainFrame: () => moved, url: APP_URL })).toBe(false)
    expect(isTrustedSender(main, { getMainFrame: () => main, url: 'file:///C:/other/index.html' })).toBe(false)
  })

  it('rejects everything before the window is registered or after it closes', () => {
    expect(isTrustedSender(main, null)).toBe(false)
    expect(isTrustedSender(main, { getMainFrame: () => null, url: APP_URL })).toBe(false)
  })
})

describe('isForeignNavigation', () => {
  const target: TrustedWindow = { getMainFrame: () => null, url: APP_URL }

  it('allows the loaded page and blocks anything else', () => {
    expect(isForeignNavigation(APP_URL, target)).toBe(false)
    expect(isForeignNavigation('https://example.com/', target)).toBe(true)
    expect(isForeignNavigation(APP_URL, null)).toBe(true)
  })
})
