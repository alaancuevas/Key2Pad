import type { GamepadState } from '@shared/types'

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

interface Props {
  state: GamepadState
  /** How far the stick knob travels, in drawing units. The overlay keeps the default. */
  stickRange?: number
}

const isPressed = (buttons: number, flag: number): boolean => (buttons & flag) !== 0
const normStick = (v: number): number => Math.max(-1, Math.min(1, v / 32767))
const normTrig  = (v: number): number => Math.max(0, Math.min(1, v / 255))

// Standard Xbox ABXY colors
const COLOR_A = '#16C60C'
const COLOR_B = '#E70F0F'
const COLOR_X = '#005DC4'
const COLOR_Y = '#F8B40C'

const STICK_RANGE = 7

/**
 * Angular gamepad drawing. The sticks, the D-Pad and the ABXY cluster
 * each sit in a hexagonal housing.
 */
export function GamepadVisual({ state, stickRange = STICK_RANGE }: Props): JSX.Element {
  const b = state.buttons
  const lx =  normStick(state.leftStickX)
  const ly = -normStick(state.leftStickY)
  const rx =  normStick(state.rightStickX)
  const ry = -normStick(state.rightStickY)
  const lt = normTrig(state.leftTrigger)
  const rt = normTrig(state.rightTrigger)

  const lsActive = lx !== 0 || ly !== 0 || isPressed(b, BTN.LEFT_THUMB)
  const rsActive = rx !== 0 || ry !== 0 || isPressed(b, BTN.RIGHT_THUMB)

  return (
    <svg
      viewBox="0 0 340 220"
      className="gamepad-svg"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
    >
      <defs>
        <linearGradient id="gp-brand" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="#7B2FBE" />
          <stop offset="55%"  stopColor="#9d4fd6" />
          <stop offset="100%" stopColor="#00E5FF" />
        </linearGradient>
        <linearGradient id="gp-brand-soft" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="rgba(123, 47, 190, 0.35)" />
          <stop offset="100%" stopColor="rgba(0, 229, 255, 0.35)" />
        </linearGradient>
        <linearGradient id="gp-body" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%"   stopColor="#1d1d28" />
          <stop offset="55%"  stopColor="#13131a" />
          <stop offset="100%" stopColor="#0a0a10" />
        </linearGradient>
        <linearGradient id="gp-panel" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%"   stopColor="#28283a" />
          <stop offset="100%" stopColor="#13131a" />
        </linearGradient>
        <linearGradient id="gp-trigger" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#7B2FBE" />
          <stop offset="100%" stopColor="#00E5FF" />
        </linearGradient>
        <filter id="gp-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="gp-glow-strong" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Triggers */}
      {/* LT */}
      <polygon
        points="46,12 110,12 116,22 40,22"
        fill="#1a1a22"
        stroke="rgba(229,226,225,0.10)"
        strokeWidth="0.8"
      />
      {lt > 0.02 && (
        <polygon
          points={`46,12 ${46 + 64 * lt},12 ${46 + 64 * lt + 6 * lt},22 40,22`}
          fill="url(#gp-trigger)"
          opacity={0.7 + lt * 0.3}
          filter={lt > 0.4 ? 'url(#gp-glow)' : undefined}
        />
      )}
      <text x="78" y="20" textAnchor="middle" className="btn-label">LT</text>

      {/* RT */}
      <polygon
        points="230,12 294,12 300,22 224,22"
        fill="#1a1a22"
        stroke="rgba(229,226,225,0.10)"
        strokeWidth="0.8"
      />
      {rt > 0.02 && (
        <polygon
          points={`294,12 ${294 - 64 * rt},12 ${294 - 64 * rt - 6 * rt},22 300,22`}
          fill="url(#gp-trigger)"
          opacity={0.7 + rt * 0.3}
          filter={rt > 0.4 ? 'url(#gp-glow)' : undefined}
        />
      )}
      <text x="262" y="20" textAnchor="middle" className="btn-label">RT</text>

      {/* Bumpers (LB / RB), trapezoid */}
      <polygon
        points="40,28 116,28 122,40 34,40"
        fill={isPressed(b, BTN.LB) ? 'url(#gp-brand)' : '#1f1f28'}
        stroke="rgba(229,226,225,0.12)"
        strokeWidth="0.8"
        filter={isPressed(b, BTN.LB) ? 'url(#gp-glow)' : undefined}
      />
      <text x="78" y="36" textAnchor="middle" className="btn-label">LB</text>

      <polygon
        points="224,28 300,28 306,40 218,40"
        fill={isPressed(b, BTN.RB) ? 'url(#gp-brand)' : '#1f1f28'}
        stroke="rgba(229,226,225,0.12)"
        strokeWidth="0.8"
        filter={isPressed(b, BTN.RB) ? 'url(#gp-glow)' : undefined}
      />
      <text x="262" y="36" textAnchor="middle" className="btn-label">RB</text>

      {/* Body: polygonal outline with diagonal cuts */}
      <polygon
        points="
          34,40
          122,40
          134,56
          206,56
          218,40
          306,40
          324,72
          328,128
          308,176
          280,196
          238,194
          222,178
          206,148
          134,148
          118,178
          102,194
          60,196
          32,176
          12,128
          16,72
        "
        fill="url(#gp-body)"
        stroke="url(#gp-brand)"
        strokeWidth="1.5"
      />

      {/* Inner highlight edges */}
      <polyline
        points="34,40 122,40 134,56 206,56 218,40 306,40"
        fill="none"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth="0.8"
      />
      <line x1="12" y1="128" x2="32" y2="176" stroke="rgba(123, 47, 190, 0.4)" strokeWidth="0.8" />
      <line x1="328" y1="128" x2="308" y2="176" stroke="rgba(0, 229, 255, 0.4)" strokeWidth="0.8" />

      {/* Left stick housing (hexagonal panel) */}
      <g>
        <polygon
          points="60,68 96,68 108,86 96,104 60,104 48,86"
          fill="url(#gp-panel)"
          stroke="rgba(229,226,225,0.10)"
          strokeWidth="0.8"
        />
        {lsActive && (
          <polygon
            points="60,68 96,68 108,86 96,104 60,104 48,86"
            fill="none"
            stroke="#00E5FF"
            strokeWidth="1"
            opacity={0.4 + Math.max(Math.abs(lx), Math.abs(ly)) * 0.5}
            filter="url(#gp-glow)"
          />
        )}
        <circle cx="78" cy="86" r="13"
          fill="#0a0a10"
          stroke="rgba(229,226,225,0.10)"
          strokeWidth="0.6"
        />
        <circle
          cx={78 + lx * stickRange}
          cy={86 + ly * stickRange}
          r="9"
          fill={isPressed(b, BTN.LEFT_THUMB) ? 'url(#gp-brand)' : '#2c2c38'}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="0.8"
          filter={isPressed(b, BTN.LEFT_THUMB) ? 'url(#gp-glow-strong)' : undefined}
        />
        <circle
          cx={78 + lx * stickRange - 1.5}
          cy={86 + ly * stickRange - 1.5}
          r="2.8"
          fill="rgba(255,255,255,0.18)"
        />
      </g>

      {/* D-Pad (bottom-left), hexagonal panel */}
      <g transform="translate(82,148)">
        <polygon
          points="-22,-12 22,-12 30,0 22,12 -22,12 -30,0"
          fill="url(#gp-panel)"
          stroke="rgba(229,226,225,0.10)"
          strokeWidth="0.8"
        />
        {/* Cross arms */}
        <polygon
          points="-4,-10 4,-10 4,-3 -4,-3"
          fill={isPressed(b, BTN.DPAD_UP) ? 'url(#gp-brand)' : '#15151c'}
          stroke="rgba(229,226,225,0.06)"
          strokeWidth="0.4"
          filter={isPressed(b, BTN.DPAD_UP) ? 'url(#gp-glow)' : undefined}
        />
        <polygon
          points="-4,3 4,3 4,10 -4,10"
          fill={isPressed(b, BTN.DPAD_DOWN) ? 'url(#gp-brand)' : '#15151c'}
          stroke="rgba(229,226,225,0.06)"
          strokeWidth="0.4"
          filter={isPressed(b, BTN.DPAD_DOWN) ? 'url(#gp-glow)' : undefined}
        />
        <polygon
          points="-22,-3 -3,-3 -3,3 -22,3"
          fill={isPressed(b, BTN.DPAD_LEFT) ? 'url(#gp-brand)' : '#15151c'}
          stroke="rgba(229,226,225,0.06)"
          strokeWidth="0.4"
          filter={isPressed(b, BTN.DPAD_LEFT) ? 'url(#gp-glow)' : undefined}
        />
        <polygon
          points="3,-3 22,-3 22,3 3,3"
          fill={isPressed(b, BTN.DPAD_RIGHT) ? 'url(#gp-brand)' : '#15151c'}
          stroke="rgba(229,226,225,0.06)"
          strokeWidth="0.4"
          filter={isPressed(b, BTN.DPAD_RIGHT) ? 'url(#gp-glow)' : undefined}
        />
        <polygon
          points="-3,-3 3,-3 3,3 -3,3"
          fill="#0a0a10"
        />
      </g>

      {/* Right stick housing (bottom-right) */}
      <g>
        <polygon
          points="244,142 280,142 292,160 280,178 244,178 232,160"
          fill="url(#gp-panel)"
          stroke="rgba(229,226,225,0.10)"
          strokeWidth="0.8"
        />
        {rsActive && (
          <polygon
            points="244,142 280,142 292,160 280,178 244,178 232,160"
            fill="none"
            stroke="#00E5FF"
            strokeWidth="1"
            opacity={0.4 + Math.max(Math.abs(rx), Math.abs(ry)) * 0.5}
            filter="url(#gp-glow)"
          />
        )}
        <circle cx="262" cy="160" r="13"
          fill="#0a0a10"
          stroke="rgba(229,226,225,0.10)"
          strokeWidth="0.6"
        />
        <circle
          cx={262 + rx * stickRange}
          cy={160 + ry * stickRange}
          r="9"
          fill={isPressed(b, BTN.RIGHT_THUMB) ? 'url(#gp-brand)' : '#2c2c38'}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="0.8"
          filter={isPressed(b, BTN.RIGHT_THUMB) ? 'url(#gp-glow-strong)' : undefined}
        />
        <circle
          cx={262 + rx * stickRange - 1.5}
          cy={160 + ry * stickRange - 1.5}
          r="2.8"
          fill="rgba(255,255,255,0.18)"
        />
      </g>

      {/* ABXY cluster (top-right), hexagonal panel */}
      <g transform="translate(258,86)">
        {/* Hex backplate */}
        <polygon
          points="-22,-12 22,-12 30,0 22,12 -22,12 -30,0"
          fill="url(#gp-panel)"
          stroke="rgba(229,226,225,0.10)"
          strokeWidth="0.8"
        />
        {/* Y: top */}
        <g transform="translate(0,-13)">
          <circle r="8.5"
            fill={isPressed(b, BTN.Y) ? COLOR_Y : '#1a1a22'}
            stroke={isPressed(b, BTN.Y) ? COLOR_Y : 'rgba(248,180,12,0.4)'}
            strokeWidth="1.2"
            filter={isPressed(b, BTN.Y) ? 'url(#gp-glow-strong)' : undefined}
          />
          <text textAnchor="middle" y="3" className="btn-label-abxy"
            style={{ fill: isPressed(b, BTN.Y) ? '#0a0a10' : '#F8B40C' }}>Y</text>
        </g>
        {/* X: left */}
        <g transform="translate(-15,0)">
          <circle r="8.5"
            fill={isPressed(b, BTN.X) ? COLOR_X : '#1a1a22'}
            stroke={isPressed(b, BTN.X) ? COLOR_X : 'rgba(0,93,196,0.55)'}
            strokeWidth="1.2"
            filter={isPressed(b, BTN.X) ? 'url(#gp-glow-strong)' : undefined}
          />
          <text textAnchor="middle" y="3" className="btn-label-abxy"
            style={{ fill: isPressed(b, BTN.X) ? '#fff' : '#5DA0FF' }}>X</text>
        </g>
        {/* B: right */}
        <g transform="translate(15,0)">
          <circle r="8.5"
            fill={isPressed(b, BTN.B) ? COLOR_B : '#1a1a22'}
            stroke={isPressed(b, BTN.B) ? COLOR_B : 'rgba(231,15,15,0.5)'}
            strokeWidth="1.2"
            filter={isPressed(b, BTN.B) ? 'url(#gp-glow-strong)' : undefined}
          />
          <text textAnchor="middle" y="3" className="btn-label-abxy"
            style={{ fill: isPressed(b, BTN.B) ? '#fff' : '#FF5577' }}>B</text>
        </g>
        {/* A: bottom */}
        <g transform="translate(0,13)">
          <circle r="8.5"
            fill={isPressed(b, BTN.A) ? COLOR_A : '#1a1a22'}
            stroke={isPressed(b, BTN.A) ? COLOR_A : 'rgba(22,198,12,0.5)'}
            strokeWidth="1.2"
            filter={isPressed(b, BTN.A) ? 'url(#gp-glow-strong)' : undefined}
          />
          <text textAnchor="middle" y="3" className="btn-label-abxy"
            style={{ fill: isPressed(b, BTN.A) ? '#0a0a10' : '#22D817' }}>A</text>
        </g>
      </g>

      {/* Center cluster (Back / Guide / Start) */}
      {/* Back: elongated hexagon */}
      <g transform="translate(146,90)">
        <polygon
          points="-8,-4 6,-4 8,0 6,4 -8,4 -10,0"
          fill={isPressed(b, BTN.BACK) ? 'url(#gp-brand)' : '#1a1a22'}
          stroke="rgba(229,226,225,0.12)"
          strokeWidth="0.6"
          filter={isPressed(b, BTN.BACK) ? 'url(#gp-glow)' : undefined}
        />
      </g>

      {/* Start: same hexagon, mirrored */}
      <g transform="translate(194,90)">
        <polygon
          points="8,-4 -6,-4 -8,0 -6,4 8,4 10,0"
          fill={isPressed(b, BTN.START) ? 'url(#gp-brand)' : '#1a1a22'}
          stroke="rgba(229,226,225,0.12)"
          strokeWidth="0.6"
          filter={isPressed(b, BTN.START) ? 'url(#gp-glow)' : undefined}
        />
      </g>

      {/* Guide: hexagon with the K2 mark */}
      <g transform="translate(170,90)">
        <polygon
          points="-12,-7 12,-7 16,0 12,7 -12,7 -16,0"
          fill="#0a0a10"
          stroke="url(#gp-brand)"
          strokeWidth="1.4"
          filter="url(#gp-glow)"
        />
        <text textAnchor="middle" y="2.5"
          style={{
            fontFamily: "'Space Grotesk', 'Inter', sans-serif",
            fontSize: '8.5px',
            fontWeight: 700,
            fill: 'url(#gp-brand)',
            letterSpacing: '-0.05em'
          }}
        >K2</text>
      </g>

      {/* Decorative side accents */}
      <line x1="22" y1="92" x2="34" y2="88" stroke="url(#gp-brand-soft)" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="22" y1="100" x2="32" y2="100" stroke="url(#gp-brand-soft)" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="318" y1="92" x2="306" y2="88" stroke="url(#gp-brand-soft)" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="318" y1="100" x2="308" y2="100" stroke="url(#gp-brand-soft)" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}
