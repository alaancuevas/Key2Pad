/**
 * Ramp from the emitted value toward the target on one axis (sticks use stick-ramp). Mirror of
 * src/native/ramp_math.h: both are checked against tests/fixtures/ramp-cases.txt and
 * tests/fixtures/ramp-fuzz.txt. Without a scale it only ramps away from 0, at |target| per rampMs,
 * and every move toward 0 is at once; with one (triggers) the value moves like a pedal, with its
 * own release speed and a floor. No statement mixes a product with a sum, as in C++.
 */

export interface RampAxis {
  value: number
  target: number
  rampMs: number
  baseMs: number
  ramping: boolean
  scale: number
  releaseMs: number
  floor: number
}

/** Pedal mode settings for rampSetTarget; leaving it out gives the ramp without a scale. */
export interface RampShape {
  scale: number
  releaseMs: number
  floor: number
}

// Covers the floating point error of summing many small steps, so the last step lands on target.
const RAMP_EPSILON = 1e-9

const NO_SHAPE: RampShape = { scale: 0, releaseMs: 0, floor: 0 }

export function newRampAxis(): RampAxis {
  return { value: 0, target: 0, rampMs: 0, baseMs: 0, ramping: false, scale: 0, releaseMs: 0, floor: 0 }
}

/** Advances the ramp to nowMs and returns whether it is still running. */
export function rampStep(axis: RampAxis, nowMs: number): boolean {
  if (!axis.ramping) return false
  const dt = Math.max(0, nowMs - axis.baseMs)
  axis.baseMs = Math.max(axis.baseMs, nowMs)

  if (axis.scale > 0) {
    const up = axis.target > axis.value
    const ms = up ? axis.rampMs : axis.releaseMs
    const moved = axis.scale * dt
    const step = moved / ms
    const remaining = Math.abs(axis.target - axis.value)
    if (remaining <= step + RAMP_EPSILON) {
      axis.value = axis.target
      axis.ramping = false
    } else {
      axis.value += up ? step : -step
    }
    if (axis.target === 0 && axis.value <= axis.floor) {
      axis.value = 0
      axis.ramping = false
    }
    return axis.ramping
  }

  const step = (Math.abs(axis.target) * dt) / axis.rampMs
  const remaining = Math.abs(axis.target - axis.value)
  if (remaining <= step + RAMP_EPSILON) {
    axis.value = axis.target
    axis.ramping = false
  } else {
    axis.value += axis.target > axis.value ? step : -step
  }
  return axis.ramping
}

/** Sets a new target at nowMs. An unchanged target (keyboard auto-repeat) changes nothing. */
export function rampSetTarget(
  axis: RampAxis,
  target: number,
  rampMs: number,
  nowMs: number,
  shape: RampShape = NO_SHAPE
): void {
  if (target === axis.target) return
  // Bring a running ramp up to now first, so the time since its last step is not lost.
  if (axis.ramping) rampStep(axis, nowMs)
  axis.target = target
  axis.scale = shape.scale

  if (shape.scale > 0) {
    axis.releaseMs = shape.releaseMs
    // A floor above the target (a profile edited by hand) would skip the ramp: cap it.
    const floor = Math.max(0, shape.floor)
    axis.floor = target > 0 ? Math.min(floor, target) : floor
    const up = target > axis.value
    if (up && axis.value < axis.floor) axis.value = axis.floor
    if (target === 0 && axis.value <= axis.floor) axis.value = 0
    const ms = up ? rampMs : shape.releaseMs
    if (axis.value === target || ms <= 0) {
      axis.value = target
      axis.ramping = false
      return
    }
    axis.rampMs = rampMs
    axis.baseMs = nowMs
    axis.ramping = true
    return
  }

  const reversed = axis.value !== 0 && target > 0 !== axis.value > 0
  if (target === 0 || reversed) axis.value = 0

  if (Math.abs(target) <= Math.abs(axis.value) || rampMs <= 0) {
    axis.value = target
    axis.ramping = false
    return
  }
  axis.rampMs = rampMs
  axis.baseMs = nowMs
  axis.ramping = true
}

/** Rounds half away from zero, like std::lround in the C++ side. */
export function rampEmit(axis: RampAxis): number {
  return Math.sign(axis.value) * Math.round(Math.abs(axis.value)) || 0
}

export const TRIGGER_SCALE = 255

/**
 * A trigger's target from its keys: 0 released, the level while its level key is held too,
 * otherwise the cap. maxValue and levelValue are fractions of the full trigger.
 */
export function triggerTarget(keyDown: boolean, levelDown: boolean, maxValue: number, levelValue: number): number {
  if (!keyDown) return 0
  const fraction = levelDown ? levelValue : maxValue
  return TRIGGER_SCALE * fraction
}
