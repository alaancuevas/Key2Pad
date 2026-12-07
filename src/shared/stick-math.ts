/**
 * Target stick position for four direction keys. Mirror of src/native/stick_math.h:
 * both are checked against tests/fixtures/stick-cases.txt.
 */

const AXIS_MAX = 32767

/** Rounds half away from zero, like std::lround in the C++ side. */
function roundSymmetric(v: number): number {
  return Math.sign(v) * Math.round(Math.abs(v))
}

/**
 * travel is the stick's reach (the profile's sensitivity), clamped to 0..1.
 * With two axes held, each one is scaled by 1/sqrt(2) so the stick stays on the circle.
 * Unrounded, for the ramp to aim at; stickTarget rounds it.
 */
export function stickTargetExact(
  up: boolean,
  down: boolean,
  left: boolean,
  right: boolean,
  travel: number
): { x: number; y: number } {
  const x = (right ? 1 : 0) - (left ? 1 : 0)
  const y = (up ? 1 : 0) - (down ? 1 : 0)
  const reach = Math.min(Math.max(travel, 0), 1)
  const scale = x !== 0 && y !== 0 ? Math.SQRT1_2 : 1
  return { x: x * scale * reach * AXIS_MAX, y: y * scale * reach * AXIS_MAX }
}

export function stickTarget(
  up: boolean,
  down: boolean,
  left: boolean,
  right: boolean,
  travel: number
): { x: number; y: number } {
  const v = stickTargetExact(up, down, left, right, travel)
  return { x: roundSymmetric(v.x) || 0, y: roundSymmetric(v.y) || 0 }
}
