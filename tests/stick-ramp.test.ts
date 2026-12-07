import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stickTarget } from '../src/shared/stick-math'
import {
  MAX_CLIP_DEG,
  TURN_MS,
  newStickRamp,
  stickRampEmit,
  stickRampLag,
  stickRampSetKeys,
  stickRampStep,
  type StickRamp
} from '../src/shared/stick-ramp'

// Replays tests/fixtures/stick-ramp-cases.txt and tests/fixtures/stick-ramp-fuzz.txt, the tables
// tests/native/stick_ramp_test.cpp also reads, with the same invariants on every step:
// - the emitted angle is at most 90 degrees from the asked direction;
// - no axis goes past 32767;
// - between two states up to 16 ms apart, both at 50 % of the travel or more, the angle moves at
//   most MAX_CLIP_DEG + 90 * dt / TURN_MS (+0.05 for rounding). Only with rampMs >= 32.

interface Sample {
  t: number
  angle: number
  high: boolean
}

class Harness {
  stick: StickRamp = newStickRamp()
  rampMs = 0
  releaseMs = 0
  travel = 1
  up = false
  down = false
  left = false
  right = false
  recent: Sample[] = []
  wasHigh = false
  drops = 0
  violations: string[] = []
  where = ''

  start(ramp: number): void {
    this.stick = newStickRamp()
    this.rampMs = ramp
    this.releaseMs = 0
    this.travel = 1
    this.up = this.down = this.left = this.right = false
    this.recent = []
    this.wasHigh = false
    this.drops = 0
  }

  magnitude(e: { x: number; y: number }): number {
    const full = 32767 * Math.min(Math.max(this.travel, 0), 1)
    return full > 0 ? Math.hypot(e.x, e.y) / full : 0
  }

  trackDrops(): void {
    const mag = this.magnitude(stickRampEmit(this.stick))
    const anyKey = this.up || this.down || this.left || this.right
    if (anyKey && this.wasHigh && mag < 0.5) {
      this.drops++
      this.wasHigh = false
    }
    if (mag >= 0.5) this.wasHigh = true
    if (!anyKey) this.wasHigh = false
  }

  keys(spec: string, now: number): void {
    this.up = spec.includes('W')
    this.left = spec.includes('A')
    this.down = spec.includes('S')
    this.right = spec.includes('D')
    stickRampSetKeys(this.stick, this.up, this.down, this.left, this.right, this.travel, this.rampMs, now, this.releaseMs)
    this.trackDrops()
  }

  fail(what: string, now: number, value: number): void {
    this.violations.push(`${this.where} ${what} at ${now}: ${value}`)
  }

  step(now: number): void {
    stickRampStep(this.stick, now)
    this.trackDrops()
    const e = stickRampEmit(this.stick)
    const lag = stickRampLag(this.stick)
    if (lag > 90 + 1e-9) this.fail('lag', now, lag)
    if (Math.abs(e.x) > 32767 || Math.abs(e.y) > 32767) this.fail('axis', now, Math.max(Math.abs(e.x), Math.abs(e.y)))
    if (this.stick.dir < 0 && this.stick.releaseDir < 0 && this.stick.k !== 0) this.fail('rest k', now, this.stick.k)
    const anyKey = this.up || this.down || this.left || this.right
    if (!anyKey && !this.stick.ramping && (e.x !== 0 || e.y !== 0)) this.fail('rest output', now, Math.abs(e.x) + Math.abs(e.y))
    if (this.rampMs < 32) return
    const high = this.magnitude(e) >= 0.5
    const angle = Math.atan2(e.y, e.x) * (180 / Math.PI)
    while (this.recent.length > 0 && now - this.recent[0].t > 16) this.recent.shift()
    if (high) {
      for (const s of this.recent) {
        if (!s.high) continue
        let jump = Math.abs(angle - s.angle)
        if (jump > 180) jump = 360 - jump
        const bound = MAX_CLIP_DEG + (90 * (now - s.t)) / TURN_MS + 0.05
        if (jump > bound) this.fail('jump', now, jump - bound)
      }
    }
    this.recent.push({ t: now, angle, high })
  }
}

interface Check {
  line: number
  want: string
  got: string
}

function replayTable(): { cases: number; checks: Check[]; violations: string[] } {
  const lines = readFileSync(join(__dirname, 'fixtures', 'stick-ramp-cases.txt'), 'utf-8').split('\n')
  const h = new Harness()
  let cases = 0
  const checks: Check[] = []
  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const [op, ...args] = line.split(/\s+/)
    h.where = `line ${i + 1}`
    const num = (k: number): number => {
      const v = Number(args[k])
      if (args[k] === undefined || Number.isNaN(v)) throw new Error(`bad row at line ${i + 1}: ${line}`)
      return v
    }
    switch (op) {
      case 'ramp':
        h.start(num(0))
        cases++
        break
      case 'travel':
        h.travel = num(0)
        break
      case 'release':
        h.releaseMs = num(0)
        break
      case 'keys':
        h.keys(args[0], num(1))
        break
      case 'reset':
        h.stick = newStickRamp()
        break
      case 'step':
        h.step(num(0))
        break
      case 'run':
        for (let now = num(0); now <= num(1); now += num(2)) h.step(now)
        break
      case 'expect':
      case 'expect~': {
        const e = stickRampEmit(h.stick)
        const tol = op === 'expect~' ? 1 : 0
        const [x, y, ramping] = [num(0), num(1), num(2) === 1]
        const near = Math.abs(e.x - x) <= tol && Math.abs(e.y - y) <= tol && h.stick.ramping === ramping
        checks.push({
          line: i + 1,
          want: `${x} ${y} ${ramping}`,
          got: near ? `${x} ${y} ${ramping}` : `${e.x} ${e.y} ${h.stick.ramping}`
        })
        break
      }
      case 'drops':
        checks.push({ line: i + 1, want: `drops ${num(0)}`, got: `drops ${h.drops}` })
        break
      default:
        throw new Error(`bad row at line ${i + 1}: ${line}`)
    }
  })
  return { cases, checks, violations: h.violations }
}

// xorshift32, identical in the C++ test.
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s ^ (s << 13)) >>> 0
    s = (s ^ (s >>> 17)) >>> 0
    s = (s ^ (s << 5)) >>> 0
    return s
  }
}

const FUZZ_RUNS = 2000
const FUZZ_RAMPS = [150, 300]

function fuzzOne(h: Harness, run: number, ramp: number): { sumX: number; sumY: number; midTurn: number } {
  const next = rng(2026 + run)
  const events: { t: number; key: number; down: boolean }[] = []
  const down = [false, false, false, false]
  let t = 0
  while (t < 1200) {
    t += next() % 60
    const key = next() % 4
    down[key] = !down[key]
    events.push({ t, key, down: down[key] })
  }
  h.start(ramp)
  h.travel = run % 3 === 0 ? 0.6 : 1
  h.where = `fuzz run ${run} ramp ${ramp}`
  const held = [false, false, false, false]
  let sumX = 0
  let sumY = 0
  let midTurn = 0
  let i = 0
  for (let now = 0; now <= 1300; now++) {
    while (i < events.length && events[i].t === now) {
      held[events[i].key] = events[i].down
      i++
      const spec = (held[0] ? 'W' : '') + (held[2] ? 'A' : '') + (held[1] ? 'S' : '') + (held[3] ? 'D' : '')
      h.keys(spec || '-', now)
    }
    if (now % 4 !== 0) continue
    h.step(now)
    const e = stickRampEmit(h.stick)
    sumX += e.x
    sumY += e.y
    if (h.stick.k > 0 && h.stick.angle !== h.stick.targetAngle) midTurn++
  }
  return { sumX, sumY, midTurn }
}

const RELEASE_RUNS = 1000

// Same generator and order of draws as FuzzRelease in tests/native/stick_ramp_test.cpp.
function fuzzRelease(h: Harness, run: number): { sumX: number; sumY: number; midTurn: number } {
  const next = rng(5050 + run)
  const ramp = [0, 150, 300][next() % 3]
  const pick = next() % 3
  const release = pick === 0 ? 150 : pick === 1 ? 300 : 100 + (next() % 4901)
  const travels = [1, 0.6, 0.3]
  const changes: { t: number; key: number; travel: number }[] = []
  let t = 0
  while (t < 1200) {
    t += next() % 60
    if (next() % 8 === 0) changes.push({ t, key: -1, travel: travels[next() % 3] })
    else changes.push({ t, key: next() % 4, travel: 0 })
  }
  h.start(ramp)
  h.releaseMs = release
  h.where = `release fuzz run ${run}`
  const held = [false, false, false, false]
  let sumX = 0
  let sumY = 0
  let midTurn = 0
  let i = 0
  for (let now = 0; now <= 1600; now++) {
    while (i < changes.length && changes[i].t === now) {
      const c = changes[i++]
      if (c.key < 0) h.travel = c.travel
      else held[c.key] = !held[c.key]
      const spec = (held[0] ? 'W' : '') + (held[2] ? 'A' : '') + (held[1] ? 'S' : '') + (held[3] ? 'D' : '')
      h.keys(spec || '-', now)
    }
    if (now % 4 !== 0) continue
    h.step(now)
    const e = stickRampEmit(h.stick)
    sumX += e.x
    sumY += e.y
    if (h.stick.k > 0 && h.stick.angle !== h.stick.targetAngle) midTurn++
  }
  return { sumX, sumY, midTurn }
}

describe('stick ramp', () => {
  const table = replayTable()

  it('reads every case of the shared table', () => {
    expect(table.cases).toBeGreaterThanOrEqual(45)
    expect(table.checks.length).toBeGreaterThanOrEqual(117)
  })

  it.each(table.checks)('line $line gives $want', (c) => {
    expect(c.got).toBe(c.want)
  })

  it('keeps the invariants on every step of the table', () => {
    expect(table.violations).toEqual([])
  })

  it('matches the C++ fuzz totals and keeps the invariants', () => {
    const rows = readFileSync(join(__dirname, 'fixtures', 'stick-ramp-fuzz.txt'), 'utf-8')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => l.trim().split(/\s+/).map(Number))
    expect(rows.length).toBe(FUZZ_RUNS * FUZZ_RAMPS.length)
    const h = new Harness()
    const mismatches: string[] = []
    let k = 0
    for (const ramp of FUZZ_RAMPS) {
      for (let run = 0; run < FUZZ_RUNS; run++) {
        const [r, n, sx, sy, mid] = rows[k++]
        const got = fuzzOne(h, run, ramp)
        // Mid-turn samples use cos and sin, which may differ by one between engines.
        const ok =
          r === ramp &&
          n === run &&
          got.midTurn === mid &&
          Math.abs(got.sumX - sx) <= mid &&
          Math.abs(got.sumY - sy) <= mid
        if (!ok) mismatches.push(`ramp ${ramp} run ${run}: ${got.sumX} ${got.sumY} ${got.midTurn}`)
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([])
    expect(h.violations.slice(0, 10)).toEqual([])
  })

  it('matches the C++ release fuzz totals and keeps the invariants', () => {
    const rows = readFileSync(join(__dirname, 'fixtures', 'stick-release-fuzz.txt'), 'utf-8')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map((l) => l.trim().split(/\s+/).map(Number))
    expect(rows.length).toBe(RELEASE_RUNS)
    const h = new Harness()
    const mismatches: string[] = []
    rows.forEach(([n, sx, sy, mid], run) => {
      const got = fuzzRelease(h, run)
      // Mid-turn samples use cos and sin, which may differ by one between engines.
      const ok = n === run && got.midTurn === mid && Math.abs(got.sumX - sx) <= mid && Math.abs(got.sumY - sy) <= mid
      if (!ok) mismatches.push(`run ${run}: ${got.sumX} ${got.sumY} ${got.midTurn}`)
    })
    expect(mismatches.slice(0, 10)).toEqual([])
    expect(h.violations.slice(0, 10)).toEqual([])
  })

  it('is 2.1 exactly with no ramp', () => {
    const next = rng(77)
    const wrong: string[] = []
    for (const travel of [1, 0.6, 3, 0.1]) {
      const s = newStickRamp()
      for (let i = 0; i < 5000; i++) {
        const m = next() % 16
        const [up, down, left, right] = [(m & 1) !== 0, (m & 2) !== 0, (m & 4) !== 0, (m & 8) !== 0]
        stickRampSetKeys(s, up, down, left, right, travel, 0, i)
        stickRampStep(s, i)
        const e = stickRampEmit(s)
        const want = stickTarget(up, down, left, right, travel)
        if (e.x !== want.x || e.y !== want.y) wrong.push(`travel ${travel} mask ${m}: ${e.x} ${e.y}`)
      }
    }
    expect(wrong.slice(0, 10)).toEqual([])
  })

  it('never emits negative zero', () => {
    const s = newStickRamp()
    stickRampSetKeys(s, false, true, false, false, 1, 150, 0)
    stickRampStep(s, 0.001)
    const e = stickRampEmit(s)
    expect(Object.is(e.x, -0)).toBe(false)
  })
})
