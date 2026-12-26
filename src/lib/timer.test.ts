import { beforeEach, describe, expect, it } from 'vitest'
import { breakStart, clock, elapsed, getTimer, intervalClose, intervalCount, intervalReset, intervalSetup, intervalShown, lapStart, parseRest, remaining, restAdd, restReset, restStart, restToggle, watchLap, watchReset, watchToggle } from './timer'

describe('timer helpers', () => {
  it('reads the low end of an exercise’s rest time', () => {
    expect(parseRest('2–3 min')).toBe(120)
    expect(parseRest('1–2 min')).toBe(60)
    expect(parseRest('3–5 min')).toBe(180)
    expect(parseRest('2 min')).toBe(120)
    expect(parseRest('90 s')).toBe(90)
    expect(parseRest('as needed')).toBeNull()
  })

  it('formats times like a clock', () => {
    expect(clock(0)).toBe('0:00')
    expect(clock(75_400)).toBe('1:15')
    expect(clock(3_723_000)).toBe('1:02:03')
  })
})

describe('stopwatch', () => {
  beforeEach(() => { watchReset() })
  it('counts across pauses and records laps', () => {
    watchToggle(1_000)
    expect(elapsed(getTimer().watch, 6_000)).toBe(5_000)
    watchLap(4_000)
    watchToggle(6_000) // pause at 5 s
    expect(elapsed(getTimer().watch, 60_000)).toBe(5_000)
    watchToggle(10_000) // resume
    expect(elapsed(getTimer().watch, 12_000)).toBe(7_000)
    expect(getTimer().watch.laps).toEqual([3_000])
  })
})

describe('rest timer', () => {
  beforeEach(() => { restStart(120, 0); restToggle(0); restReset() })
  it('counts down, pauses, resumes and adds time', () => {
    restStart(90, 0)
    expect(remaining(getTimer().rest, 30_000)).toBe(60_000)
    restToggle(30_000) // pause with 60 s left
    expect(remaining(getTimer().rest, 99_000)).toBe(60_000)
    restToggle(100_000) // resume
    expect(remaining(getTimer().rest, 110_000)).toBe(50_000)
    restAdd(15, 110_000)
    expect(remaining(getTimer().rest, 110_000)).toBe(65_000)
    restToggle(110_000)
  })
  it('never shows less than zero or more than the chosen time', () => {
    restStart(60, 0)
    expect(remaining(getTimer().rest, 120_000)).toBe(0)
    expect(remaining(getTimer().rest, -5_000)).toBe(60_000)
    restToggle(0)
  })
})

describe('interval timer', () => {
  beforeEach(() => { intervalClose() })
  it('gives time to get ready before the first boxing round, then not again', () => {
    intervalSetup({ reps: 3, workSec: 120, restSec: 60, restMode: 'walk', leadSec: 10, noun: 'round' }, 'box')
    lapStart(0)
    expect(getTimer().interval).toMatchObject({ phase: 'rest', rep: 1, endsAt: 10_000, laps: [] })
    // Tapping again skips the countdown.
    lapStart(4_000)
    expect(getTimer().interval).toMatchObject({ phase: 'work', rep: 1, endsAt: 124_000 })
    breakStart(124_000)
    expect(getTimer().interval).toMatchObject({ phase: 'rest', rep: 2, endsAt: 184_000, laps: [120_000] })
    lapStart(184_000)
    expect(getTimer().interval).toMatchObject({ phase: 'work', rep: 2 })
  })
  const spec = { reps: 2, workSec: 60, restSec: 30, restMode: 'jog' as const }

  it('runs a lap, then a break, then the next lap, then finishes', () => {
    intervalSetup(spec, 'a')
    expect(getTimer().interval?.phase).toBe('idle')
    lapStart(0)
    expect(getTimer().interval).toMatchObject({ phase: 'work', endsAt: 60_000 })
    expect(intervalShown(getTimer().interval!, 15_000)).toBe(45_000)
    breakStart(58_000)
    expect(getTimer().interval).toMatchObject({ phase: 'rest', rep: 2, endsAt: 88_000, laps: [58_000] })
    lapStart(80_000) // cut the break short
    breakStart(140_000)
    expect(getTimer().interval).toMatchObject({ phase: 'done', laps: [58_000, 60_000] })
    expect(intervalCount(getTimer().interval!)).toEqual({ total: 2, done: 2 })
  })

  it('counts distance reps up until you start the break', () => {
    intervalSetup({ reps: 3, workM: 400, restSec: 90, restMode: 'jog' }, 'b')
    lapStart(1_000)
    expect(getTimer().interval?.endsAt).toBeNull()
    expect(intervalShown(getTimer().interval!, 91_000)).toBe(90_000)
  })

  it('rests longer between sets', () => {
    intervalSetup({ reps: 1, sets: 2, workSec: 30, restSec: 15, setRestSec: 180, restMode: 'stand' }, 'c')
    lapStart(0)
    breakStart(30_000)
    expect(getTimer().interval).toMatchObject({ phase: 'rest', set: 2, rep: 1, endsAt: 210_000 })
  })

  it('keeps a running timer when set up again for the same exercise', () => {
    intervalSetup(spec, 'd')
    lapStart(0)
    intervalSetup(spec, 'd')
    expect(getTimer().interval?.phase).toBe('work')
    intervalReset()
    expect(getTimer().interval).toMatchObject({ phase: 'idle', laps: [] })
  })
})
