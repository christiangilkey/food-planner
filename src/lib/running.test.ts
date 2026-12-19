import { describe, expect, it } from 'vitest'
import { cardioSession, fmtPace, fmtTime, hiitSession, paces, parseTime, predictions, predictTime, RUN_LEVELS, runOf } from './running'

describe('running maths', () => {
  it('reads times the way people type them', () => {
    expect(parseTime('25:30')).toBe(1530)
    expect(parseTime('1:45:00')).toBe(6300)
    expect(parseTime('25')).toBe(1500)
    expect(parseTime('')).toBeUndefined()
    expect(parseTime('25:75')).toBeUndefined()
    expect(parseTime('fast')).toBeUndefined()
  })

  it('formats times and paces', () => {
    expect(fmtTime(1530)).toBe('25:30')
    expect(fmtTime(6300)).toBe('1:45:00')
    expect(fmtPace(300, 'km')).toBe('5:00/km')
    expect(fmtPace(300, 'mi')).toBe('8:03/mi')
  })

  it('predicts longer races a little slower than straight scaling', () => {
    const tenK = predictTime(1500, 5000, 10000)
    expect(tenK).toBeGreaterThan(3000)
    expect(tenK).toBeLessThan(3200)
  })

  it('sets paces from a 5K: easy slower than tempo, tempo slower than intervals', () => {
    const p = paces({ level: 'regular', fiveKSec: 1500 })!
    expect(p.easy[0]).toBeGreaterThan(p.threshold)
    expect(p.threshold).toBeGreaterThan(p.interval)
    expect(p.interval).toBeLessThan(300)
    expect(paces({ level: 'regular' })).toBeNull()
  })

  it('compares the goal with the current 5K', () => {
    const pr = predictions({ level: 'regular', fiveKSec: 1500, goal: '10k', goalSec: 3000 })
    expect(pr.goalFromFiveK).toBeGreaterThan(3000)
    expect(pr.fiveKNeeded).toBeLessThan(1500)
  })

  it('fills in a level and unit from the profile', () => {
    expect(runOf(undefined, 'new', 'lb')).toMatchObject({ level: 'new', unit: 'mi' })
    expect(runOf({ level: 'trained' }, 'new', 'kg')).toMatchObject({ level: 'trained', unit: 'km' })
  })
})

describe('HIIT sessions', () => {
  it('builds real intervals at every level, with a warm-up and cool-down', () => {
    for (const level of RUN_LEVELS) {
      for (let occ = 0; occ < 4; occ++) {
        const s = hiitSession({ level, unit: 'km' }, occ, { canRun: true })
        expect(s.parts).toHaveLength(3)
        expect(s.parts[0].label).toBe('Warm-up')
        expect(s.parts[1].label).toMatch(/^Intervals/)
        expect(s.parts[2].label).toBe('Cool-down')
        const iv = s.parts[1].interval!
        expect(iv.reps).toBeGreaterThan(1)
        expect(iv.workSec ?? iv.workM).toBeTruthy()
        // Enough hard work to count: at least ~8 min of reps.
        const work = iv.workSec ? iv.reps * (iv.sets ?? 1) * iv.workSec : iv.reps * 240
        expect(work).toBeGreaterThanOrEqual(480)
      }
    }
  })

  it('gets harder as the level goes up', () => {
    const hard = (level: (typeof RUN_LEVELS)[number]) => {
      const iv = hiitSession({ level, unit: 'km' }, 0, { canRun: true }).parts[1].interval!
      return iv.reps * (iv.sets ?? 1) * (iv.workSec ?? 240)
    }
    expect(hard('new')).toBeLessThan(hard('regular'))
  })

  it('turns distance reps into time when you cannot run', () => {
    for (let occ = 0; occ < 4; occ++) {
      const iv = hiitSession({ level: 'trained', unit: 'km' }, occ, { canRun: false }).parts[1].interval!
      expect(iv.workM).toBeUndefined()
      expect(iv.workSec).toBeGreaterThan(0)
    }
  })
})

describe('cardio sessions', () => {
  it('mixes easy, long and tempo runs for runners', () => {
    const titles = [0, 1, 2].map((occ) => cardioSession({ level: 'regular', unit: 'km', fiveKSec: 1500 }, occ, { canRun: true }).parts.map((p) => p.label).join('/'))
    expect(new Set(titles).size).toBeGreaterThan(1)
  })

  it('keeps it easy with a heart condition', () => {
    for (let occ = 0; occ < 3; occ++) {
      const s = cardioSession({ level: 'regular', unit: 'km' }, occ, { canRun: true, easyOnly: true })
      expect(s.parts.every((p) => p.move !== 'hard')).toBe(true)
    }
  })
})
