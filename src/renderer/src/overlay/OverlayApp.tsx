import { useEffect, useRef, useState } from 'react'
import type { GamepadState } from '@shared/types'
import { GamepadVisual } from './GamepadVisual'

type OverlayMode = 'pill' | 'gamepad'

const ZERO_STATE: GamepadState = {
  buttons: 0,
  leftTrigger: 0,
  rightTrigger: 0,
  leftStickX: 0,
  leftStickY: 0,
  rightStickX: 0,
  rightStickY: 0
}

// Xbox 360 button flags (XUSB_BUTTON)
const BTN = {
  DPAD_UP:     0x0001,
  DPAD_DOWN:   0x0002,
  DPAD_LEFT:   0x0004,
  DPAD_RIGHT:  0x0008,
  START:       0x0010,
  BACK:        0x0020,
  LEFT_THUMB:  0x0040,
  RIGHT_THUMB: 0x0080,
  LB:          0x0100,
  RB:          0x0200,
  A:           0x1000,
  B:           0x2000,
  X:           0x4000,
  Y:           0x8000
} as const

const BTN_LABELS: Record<number, string> = {
  [BTN.DPAD_UP]:     '↑',
  [BTN.DPAD_DOWN]:   '↓',
  [BTN.DPAD_LEFT]:   '←',
  [BTN.DPAD_RIGHT]:  '→',
  [BTN.START]:       '☰',
  [BTN.BACK]:        '⊟',
  [BTN.LEFT_THUMB]:  'L3',
  [BTN.RIGHT_THUMB]: 'R3',
  [BTN.LB]:          'LB',
  [BTN.RB]:          'RB',
  [BTN.A]:           'A',
  [BTN.B]:           'B',
  [BTN.X]:           'X',
  [BTN.Y]:           'Y'
}

const BTN_COLORS: Record<number, string> = {
  [BTN.A]: 'success',
  [BTN.B]: 'error',
  [BTN.X]: 'cyan',
  [BTN.Y]: 'warning',
  [BTN.LB]: 'purple',
  [BTN.RB]: 'purple',
  [BTN.LEFT_THUMB]: 'cyan',
  [BTN.RIGHT_THUMB]: 'cyan',
  [BTN.START]: 'muted',
  [BTN.BACK]: 'muted'
}

const STICK_THRESHOLD = 0.5    // stick magnitude (0..1) that counts as pressed
const TRIGGER_THRESHOLD = 0.15 // trigger value (0..1) that counts as pressed; low so a 20 % level key shows too
const MAX_CHIPS = 20           // cap on chips; the oldest leave on the left,
                               // where the mask gradient fades them out.

interface Chip {
  id: number
  label: string
  color: string
  enteredAt: number
}

let chipCounter = 0

export function OverlayApp(): JSX.Element {
  const [chips, setChips] = useState<Chip[]>([])
  const [pipelineStatus, setPipelineStatus] = useState<string>('stopped')
  const [mode, setMode] = useState<OverlayMode>('pill')
  const [renderState, setRenderState] = useState<GamepadState>(ZERO_STATE)
  const stateRef = useRef<GamepadState>(ZERO_STATE)
  const prevRef = useRef<GamepadState>(ZERO_STATE)
  const chipsRef = useRef<Chip[]>([])

  function pushChip(label: string, color = 'default'): void {
    const chip: Chip = { id: chipCounter++, label, color, enteredAt: performance.now() }
    chipsRef.current = [...chipsRef.current, chip].slice(-MAX_CHIPS)
    setChips(chipsRef.current)
  }

  useEffect(() => {
    const cleanupGamepad = window.overlay.onGamepadState((s) => {
      stateRef.current = s
    })
    const cleanupStatus = window.overlay.onPipelineStatus((status) => {
      setPipelineStatus(status)
      if (status === 'stopped') {
        stateRef.current = ZERO_STATE
        prevRef.current = ZERO_STATE
        chipsRef.current = []
        setChips([])
        setRenderState(ZERO_STATE)
      }
    })

    const cleanupMode = window.overlay.onMode?.((m) => setMode(m))

    // Diff loop at 60fps: finds new presses and syncs renderState for gamepad mode.
    const diffInterval = setInterval(() => {
      const cur = stateRef.current
      const prev = prevRef.current
      setRenderState({ ...cur })

      // Buttons: bits that went from 0 to 1
      const newlyPressed = (cur.buttons ^ prev.buttons) & cur.buttons
      if (newlyPressed) {
        for (const bit of Object.values(BTN)) {
          if ((newlyPressed & bit) !== 0) {
            pushChip(BTN_LABELS[bit] ?? '?', BTN_COLORS[bit] ?? 'default')
          }
        }
      }

      // Sticks: magnitude crosses the threshold
      const lsMag    = Math.hypot(cur.leftStickX  / 32767, cur.leftStickY  / 32767)
      const rsMag    = Math.hypot(cur.rightStickX / 32767, cur.rightStickY / 32767)
      const lsPrev   = Math.hypot(prev.leftStickX  / 32767, prev.leftStickY  / 32767)
      const rsPrev   = Math.hypot(prev.rightStickX / 32767, prev.rightStickY / 32767)

      if (lsMag >= STICK_THRESHOLD && lsPrev < STICK_THRESHOLD) pushChip('LS', 'cyan')
      if (rsMag >= STICK_THRESHOLD && rsPrev < STICK_THRESHOLD) pushChip('RS', 'cyan')

      // Triggers: value crosses the threshold
      const lt    = (cur.leftTrigger  ?? 0) / 255
      const rt    = (cur.rightTrigger ?? 0) / 255
      const ltPrev = (prev.leftTrigger  ?? 0) / 255
      const rtPrev = (prev.rightTrigger ?? 0) / 255
      if (lt >= TRIGGER_THRESHOLD && ltPrev < TRIGGER_THRESHOLD) pushChip('LT', 'purple')
      if (rt >= TRIGGER_THRESHOLD && rtPrev < TRIGGER_THRESHOLD) pushChip('RT', 'purple')

      prevRef.current = { ...cur }
    }, 16)

    return () => {
      clearInterval(diffInterval)
      cleanupGamepad()
      cleanupStatus()
      cleanupMode?.()
    }
  }, [])

  if (pipelineStatus === 'stopped') {
    return <div className="overlay-hidden" />
  }

  if (mode === 'gamepad') {
    return (
      <div className={`overlay-gamepad ${pipelineStatus === 'paused' ? 'is-paused' : ''}`}>
        <GamepadVisual state={renderState} />
        {pipelineStatus === 'paused' && <div className="overlay-paused-badge">PAUSED</div>}
      </div>
    )
  }

  return (
    <div className={`keys-pill ${pipelineStatus === 'paused' ? 'is-paused' : ''}`}>
      <div className="keys-pill-track">
        {chips.map((chip) => (
          <span key={chip.id} className={`keys-chip keys-chip-${chip.color}`}>
            {chip.label}
          </span>
        ))}
      </div>
      <div className="keys-status">
        <span className={`keys-status-dot ${pipelineStatus === 'paused' ? 'is-paused' : 'is-live'}`} />
        <span className="keys-status-label">{pipelineStatus === 'paused' ? 'PAUSED' : 'LIVE'}</span>
      </div>
    </div>
  )
}
