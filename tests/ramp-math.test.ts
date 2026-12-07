import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  newRampAxis,
  rampEmit,
  rampSetTarget,
  rampStep,
  triggerTarget,
  TRIGGER_SCALE,
  type RampShape
} from '../src/shared/ramp-math'

interface Check {
  line: number
  emitted: number
  ramping: boolean
  got: { emitted: number; ramping: boolean }
}

// Replays tests/fixtures/ramp-cases.txt, the table tests/native/ramp_math_test.cpp also reads.
function replay(): { cases: number; checks: Check[] } {
  const lines = readFileSync(join(__dirname, 'fixtures', 'ramp-cases.txt'), 'utf-8').split('\n')
  let axis = newRampAxis()
  let rampMs = 0
  let shape: RampShape = { scale: 0, releaseMs: 0, floor: 0 }
  let cases = 0
  const checks: Check[] = []
  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const [op, ...args] = line.split(/\s+/)
    if (op === 'ramp') {
      rampMs = Number(args[0])
      shape = { scale: 0, releaseMs: 0, floor: 0 }
      for (let k = 1; k < args.length; k += 2) {
        const value = Number(args[k + 1])
        if (Number.isNaN(value)) throw new Error(`bad row at line ${i + 1}: ${line}`)
        if (args[k] === 'scale') shape.scale = value
        else if (args[k] === 'release') shape.releaseMs = value
        else if (args[k] === 'floor') shape.floor = value
        else throw new Error(`bad row at line ${i + 1}: ${line}`)
      }
      axis = newRampAxis()
      cases++
      return
    }
    const n = args.map(Number)
    if (n.some((v) => Number.isNaN(v))) throw new Error(`bad row at line ${i + 1}: ${line}`)
    switch (op) {
      case 'target':
        rampSetTarget(axis, n[0], rampMs, n[1], shape)
        break
      case 'step':
        rampStep(axis, n[0])
        break
      case 'run':
        for (let now = n[0]; now <= n[1]; now += n[2]) rampStep(axis, now)
        break
      case 'expect':
        checks.push({
          line: i + 1,
          emitted: n[0],
          ramping: n[1] === 1,
          got: { emitted: rampEmit(axis), ramping: axis.ramping }
        })
        break
      default:
        throw new Error(`bad row at line ${i + 1}: ${line}`)
    }
  })
  return { cases, checks }
}

describe('ramp math', () => {
  const { cases, checks } = replay()

  it('reads every case of the shared table', () => {
    expect(cases).toBeGreaterThanOrEqual(22)
    expect(checks.length).toBeGreaterThanOrEqual(65)
  })

  it.each(checks)('line $line emits $emitted, ramping $ramping', (c) => {
    expect(c.got).toEqual({ emitted: c.emitted, ramping: c.ramping })
  })

  it('brings both diagonal axes to the target at the same time', () => {
    const x = newRampAxis()
    const y = newRampAxis()
    rampSetTarget(x, 23170, 150, 0)
    rampSetTarget(y, -23170, 150, 0)
    for (let now = 4; now < 150; now += 4) {
      rampStep(x, now)
      rampStep(y, now)
      expect(Math.abs(x.value)).toBeCloseTo(Math.abs(y.value), 9)
      expect(x.ramping && y.ramping).toBe(true)
    }
    rampStep(x, 150)
    rampStep(y, 150)
    expect([rampEmit(x), rampEmit(y), x.ramping, y.ramping]).toEqual([23170, -23170, false, false])
  })

  it('never emits negative zero', () => {
    const axis = newRampAxis()
    rampSetTarget(axis, -0.4, 0, 0)
    expect(Object.is(rampEmit(axis), -0)).toBe(false)
  })

  it('matches the trigger fuzz of the C++ side exactly', () => {
    const golden = readFileSync(join(__dirname, 'fixtures', 'ramp-fuzz.txt'), 'utf-8')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => l.split(/\s+/).map(Number))
    expect(golden).toHaveLength(FUZZ_RUNS)
    const wrong = golden.filter(([run, sum, hash]) => {
      const got = fuzzOne(run)
      return got.sum !== sum || got.hash !== hash
    })
    expect(wrong).toEqual([])
  })
})

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s ^ (s << 13)) >>> 0
    s = (s ^ (s >>> 17)) >>> 0
    s = (s ^ (s << 5)) >>> 0
    return s
  }
}

const FUZZ_RUNS = 1000

// Same generator and order of draws as FuzzOne in tests/native/ramp_math_test.cpp.
function fuzzOne(run: number): { sum: number; hash: number } {
  const next = rng(4242 + run)
  const ramps = [0, 150, 300]
  const pickRamp = next() % 4
  const rampMs = pickRamp < 3 ? ramps[pickRamp] : next() % 5001
  const pickRelease = next() % 4
  const releaseMs = pickRelease < 3 ? ramps[pickRelease] : next() % 5001
  const maxValue = 0.5 + (next() % 11) * 0.05
  const startValue = (next() % 7) * 0.05
  const levelValue = 0.2 + (next() % 17) * 0.05
  const shape: RampShape = { scale: TRIGGER_SCALE, releaseMs, floor: TRIGGER_SCALE * startValue }

  const events: { at: number; level: boolean }[] = []
  let t = 0
  while (events.length < 64) {
    t += next() % 120
    if (t > 1500) break
    events.push({ at: t, level: next() % 3 === 0 })
  }

  const axis = newRampAxis()
  let keyDown = false
  let levelDown = false
  let i = 0
  let sum = 0
  let hash = 2166136261
  for (let now = 0; now <= 2000; now += 4) {
    while (i < events.length && events[i].at <= now) {
      if (events[i].level) levelDown = !levelDown
      else keyDown = !keyDown
      rampSetTarget(axis, triggerTarget(keyDown, levelDown, maxValue, levelValue), rampMs, events[i].at, shape)
      i++
    }
    rampStep(axis, now)
    const emitted = rampEmit(axis)
    sum += emitted
    hash = Math.imul((hash ^ emitted) >>> 0, 16777619) >>> 0
  }
  return { sum, hash }
}

