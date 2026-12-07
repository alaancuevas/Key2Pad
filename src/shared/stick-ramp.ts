/**
 * Smoothing for one stick driven by four keys. Mirror of src/native/stick_ramp.h: both are checked
 * against tests/fixtures/stick-ramp-cases.txt. The rules are described in the C++ header.
 *
 * Same operations in the same order as the header, so both sides compute the same values. No
 * statement mixes a product with a sum; each product gets its own variable.
 */

import { stickTargetExact } from './stick-math'

export const TURN_MS = 125
export const MAX_LAG_DEG = 90
export const MAX_CLIP_DEG = 25
export const CLIP_WINDOW_MS = 16
export const RESUME_MS = 100

export interface StickRamp {
  k: number
  angle: number
  targetAngle: number
  kRate: number
  angleRate: number
  baseMs: number
  ramping: boolean
  dir: number
  travel: number
  heldK: number
  heldAngle: number
  heldDir: number
  releasedAt: number
  lastClipAt: number
  // While releasing: the direction it had (for the output) and how fast k falls.
  releaseDir: number
  releaseRate: number
}

export function newStickRamp(): StickRamp {
  return {
    k: 0,
    angle: 0,
    targetAngle: 0,
    kRate: 0,
    angleRate: 0,
    baseMs: 0,
    ramping: false,
    dir: -1,
    travel: 1,
    heldK: 0,
    heldAngle: 0,
    heldDir: -1,
    releasedAt: -1e18,
    lastClipAt: -1e18,
    releaseDir: -1,
    releaseRate: 0
  }
}

const DIR_TABLE = [
  [5, 6, 7],
  [4, -1, 0],
  [3, 2, 1]
]

/** Direction index 0..7 counterclockwise from right (2 = up, 4 = left, 6 = down), or -1 for none. */
export function stickDirIndex(up: boolean, down: boolean, left: boolean, right: boolean): number {
  const x = (right ? 1 : 0) - (left ? 1 : 0)
  const y = (up ? 1 : 0) - (down ? 1 : 0)
  return DIR_TABLE[y + 1][x + 1]
}

/** Steps of 45 degrees between two directions, 0..4. */
export function stickDirSteps(a: number, b: number): number {
  const d = (((a - b) % 8) + 8) % 8
  return d > 4 ? 8 - d : d
}

function wrap360(a: number): number {
  if (a < 0) a += 360
  if (a >= 360) a -= 360
  return a
}

/** Signed difference to - from, in (-180, 180]. */
export function stickAngleDiff(to: number, from: number): number {
  let d = to - from
  while (d > 180) d -= 360
  while (d <= -180) d += 360
  return d
}

/** Advances k and the angle to nowMs and returns whether the stick is still moving. */
export function stickRampStep(s: StickRamp, nowMs: number): boolean {
  if (!s.ramping) return false
  const dt = Math.max(0, nowMs - s.baseMs)
  s.baseMs = Math.max(s.baseMs, nowMs)

  if (s.dir < 0) {
    // Releasing: only k falls; the angle stays.
    const fall = s.releaseRate * dt
    s.k = s.k <= fall + 1e-12 ? 0 : s.k - fall
    if (s.k === 0) s.releaseDir = -1
    s.ramping = s.k > 0
    return s.ramping
  }

  const dk = s.kRate * dt
  const kLeft = 1 - s.k
  s.k = kLeft <= dk + 1e-12 ? 1 : s.k + dk

  const da = stickAngleDiff(s.targetAngle, s.angle)
  const turn = s.angleRate * dt
  if (Math.abs(da) <= turn + 1e-9) {
    s.angle = s.targetAngle
  } else {
    s.angle = wrap360(da > 0 ? s.angle + turn : s.angle - turn)
  }
  s.ramping = !(s.k === 1 && s.angle === s.targetAngle)
  return s.ramping
}

/**
 * Applies the held keys at nowMs. travel is the profile's sensitivity, clamped to 0..1. releaseMs 0
 * releases at once; the validator keeps any other value at 100 ms or more.
 */
export function stickRampSetKeys(
  s: StickRamp,
  up: boolean,
  down: boolean,
  left: boolean,
  right: boolean,
  travel: number,
  rampMs: number,
  nowMs: number,
  releaseMs = 0
): void {
  travel = Math.min(Math.max(travel, 0), 1)
  const dir = stickDirIndex(up, down, left, right)
  // Keyboard auto-repeat, or a key of another control: nothing changes.
  if (dir === s.dir && travel === s.travel) return
  if (s.ramping) stickRampStep(s, nowMs)
  s.travel = travel

  // Already releasing (a travel change, or no key again): keep going down.
  if (dir < 0 && s.dir < 0 && s.releaseDir >= 0) return
  if (dir < 0 && releaseMs > 0 && s.k > 0) {
    s.releaseDir = s.dir
    s.dir = -1
    s.releaseRate = 1 / releaseMs
    s.baseMs = nowMs
    s.ramping = true
    return
  }

  if (dir < 0) {
    if (s.k > 0) {
      s.heldK = s.k
      s.heldAngle = s.angle
      s.heldDir = s.dir
      s.releasedAt = nowMs
    }
    s.dir = -1
    s.k = 0
    s.ramping = false
    return
  }

  const target = dir * 45
  let fromDir = s.dir >= 0 ? s.dir : s.releaseDir
  s.releaseDir = -1
  if (s.k === 0 && nowMs - s.releasedAt <= RESUME_MS) {
    s.k = s.heldK
    s.angle = s.heldAngle
    fromDir = s.heldDir
  }
  s.releasedAt = -1e18
  if (s.k > 0 && fromDir >= 0 && stickDirSteps(dir, fromDir) > 2) s.k = 0
  if (s.k === 0) s.angle = target

  const lag = stickAngleDiff(target, s.angle)
  if (s.k > 0 && Math.abs(lag) > MAX_LAG_DEG) {
    const excess = Math.abs(lag) - MAX_LAG_DEG
    if (excess <= MAX_CLIP_DEG && nowMs - s.lastClipAt > CLIP_WINDOW_MS) {
      s.angle = wrap360(lag > 0 ? target - MAX_LAG_DEG : target + MAX_LAG_DEG)
      s.lastClipAt = nowMs
    } else {
      s.k = 0
      s.angle = target
    }
  }

  s.dir = dir
  s.targetAngle = target
  if (rampMs <= 0) {
    s.k = 1
    s.angle = target
    s.ramping = false
    return
  }
  s.baseMs = nowMs
  s.kRate = 1 / rampMs
  s.angleRate = 90 / TURN_MS
  s.ramping = !(s.k === 1 && s.angle === target)
}

/** Degrees between the emitted angle and the asked direction (0 with no direction or at rest). */
export function stickRampLag(s: StickRamp): number {
  if (s.dir < 0 || s.k === 0) return 0
  return Math.abs(stickAngleDiff(s.targetAngle, s.angle))
}

/** Rounds half away from zero, like std::lround in the C++ side. */
function roundSymmetric(v: number): number {
  return Math.sign(v) * Math.round(Math.abs(v)) || 0
}

// up, down, left, right for each direction index
const DIR_KEYS: ReadonlyArray<readonly [boolean, boolean, boolean, boolean]> = [
  [false, false, false, true],
  [true, false, false, true],
  [true, false, false, false],
  [true, false, true, false],
  [false, false, true, false],
  [false, true, true, false],
  [false, true, false, false],
  [false, true, false, true]
]

/**
 * On the asked direction the output is stickTargetExact scaled by k, so at rest and at the end of a
 * turn it equals stickTarget. Only mid-turn uses cos and sin.
 */
export function stickRampEmit(s: StickRamp): { x: number; y: number } {
  const dir = s.dir >= 0 ? s.dir : s.releaseDir
  if (dir < 0 || s.k === 0) return { x: 0, y: 0 }
  if (s.angle === s.targetAngle) {
    const [up, down, left, right] = DIR_KEYS[dir]
    const v = stickTargetExact(up, down, left, right, s.travel)
    const vx = v.x * s.k
    const vy = v.y * s.k
    return { x: roundSymmetric(vx), y: roundSymmetric(vy) }
  }
  const reach = 32767 * s.travel
  const r = reach * s.k
  const rad = s.angle * (Math.PI / 180)
  const cx = r * Math.cos(rad)
  const cy = r * Math.sin(rad)
  return { x: roundSymmetric(cx), y: roundSymmetric(cy) }
}
