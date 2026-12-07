/**
 * A trigger's driving settings with the defaults filled in, as the native addon receives them
 * (ReadTriggerSettings in src/native/addon.cpp) and as the editor's live test uses them. A profile
 * without the 2.2 fields gets the trigger as before: instant release, full travel, no floor, no level.
 */

import type { TriggerConfig } from './types'
import { TRIGGER_SCALE, type RampShape } from './ramp-math'

export interface TriggerSettings {
  releaseMs: number
  maxValue: number
  startValue: number
  levelKey: number
  levelValue: number
}

export function triggerSettings(t: TriggerConfig): TriggerSettings {
  const maxValue = t.maxValue ?? 1
  return {
    releaseMs: t.releaseTimeMs ?? 0,
    maxValue,
    startValue: t.startValue ?? 0,
    levelKey: t.level?.vkCode ?? 0,
    levelValue: t.level?.value ?? maxValue
  }
}

/** The pedal mode shape of ramp-math for these settings. */
export function triggerShape(s: TriggerSettings): RampShape {
  return { scale: TRIGGER_SCALE, releaseMs: s.releaseMs, floor: TRIGGER_SCALE * s.startValue }
}
