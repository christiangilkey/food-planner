import { describe, expect, it } from 'vitest'
import { isLiftDay, type DayPart } from '../data/training'
import { SOURCES } from '../data/sources'
import type { FitnessSettings, LiftEntry } from '../types'
import { analyzeWeek, recoveryWindows, type LoadContext } from './muscleLoad'
import { defaultState } from './store'
import { buildProgram, weekLayout } from './training'
import { FREQUENCY_CLAIMS, moveDayEdits, partHint, PLAN_CLAIMS, restIssues, suggestWeeks } from './weekPlan'

const base = defaultState()
const fit = (patch: Partial<FitnessSettings>): FitnessSettings => ({ ...base.fitness, enabled: true, access: 'gym', experience: 'some', goal: 'hypertrophy', ...patch })
const ctx = (patch: Partial<LoadContext> = {}): LoadContext => ({ experience: 'some', log: [], today: '2026-11-28', todayWeekday: 5, ...patch })
/** "push pull - legs+hiit - - -" as a Monday-to-Sunday week. */
const days = (s: string) => s.split(' ').map((d) => (d === '-' ? [] : d.split('+')) as DayPart[])
const week = (s: string, patch: Partial<FitnessSettings> = {}) => fit({ layout: 'custom', week: days(s), ...patch })
const issuesOf = (f: FitnessSettings) => {
  const program = buildProgram(f, base.profile)
  return restIssues(program, analyzeWeek(program, ctx({ experience: f.experience })))
}
const optionsOf = (f: FitnessSettings) => suggestWeeks(f, base.profile, ctx({ experience: f.experience }))!.options
const liftDays = (w: DayPart[][]) => w.filter((d) => d.some(isLiftDay)).length
const count = (w: DayPart[][], x: DayPart) => w.filter((d) => d.includes(x)).length

describe('rest between training days', () => {
  it('names the muscles, the day and where they are still tired from', () => {
    const issues = issuesOf(week('push push legs - pull - -'))
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ weekday: 1, from: 0, fromLog: false })
    expect(issues[0].muscles).toContain('chest')
    expect(issues[0].recovered).toBeLessThan(50)
    expect(issues[0].text).toMatch(/Chest.* only about \d+% recovered from Mon$/)
  })

  it('wraps around the week, so Sunday counts as the day before Monday', () => {
    expect(issuesOf(week('push - legs - pull - push')).some((x) => x.weekday === 0 && x.from === 6)).toBe(true)
  })

  it('is quiet for the standard weeks', () => {
    for (const experience of ['new', 'some', 'advanced'] as const) {
      for (const n of [2, 3, 4, 5, 6]) expect(issuesOf(fit({ days: n, experience })), `${experience}, ${n} days`).toEqual([])
    }
  })

  it('flags intervals on a leg day, not on other days', () => {
    expect(issuesOf(week('upper lower+hiit - upper lower - -')).filter((x) => x.from === null).map((x) => x.weekday)).toEqual([1])
    expect(issuesOf(week('upper+hiit lower - upper lower - -')).filter((x) => x.from === null)).toEqual([])
  })

  it('uses what was really lifted for today', () => {
    // Nothing planned on Friday, but a hard chest session was logged that day.
    const f = week('- - legs - - push -')
    const program = buildProgram(f, base.profile)
    const log: LiftEntry[] = [{ date: '2026-11-27', exercise: 'bench', unit: 'kg', sets: Array.from({ length: 6 }, () => ({ weight: 60, reps: 8 })) }]
    const plan = restIssues(program, analyzeWeek(program, ctx()))
    const real = restIssues(program, analyzeWeek(program, ctx({ log })))
    expect(plan).toEqual([])
    expect(real).toHaveLength(1)
    expect(real[0]).toMatchObject({ weekday: 5, from: 4, fromLog: true })
    expect(real[0].text).toContain('from your log')
  })
})

describe('suggested weeks', () => {
  it('spaces out back-to-back days that work the same muscles', () => {
    for (const w of ['push push legs - pull - -', 'full full full - - - -', 'push+legs pull+legs - push pull - -', 'full full full full full - -']) {
      const f = week(w)
      const options = optionsOf(f)
      expect(issuesOf(f).length, w).toBeGreaterThan(0)
      expect(options.length, w).toBeGreaterThan(0)
      expect(Math.min(...options.map((o) => o.issues.length)), w).toBe(0)
    }
  })

  it('offers the same sessions in a better order first when that is enough', () => {
    const [first] = optionsOf(week('push push legs - pull - -'))
    expect(first).toMatchObject({ sameDays: true, newSplit: false, issues: [] })
    expect(first.week.flat().sort()).toEqual(['legs', 'pull', 'push', 'push'])
  })

  it('leaves a well-planned week alone', () => {
    for (const goal of ['hypertrophy', 'recomp', 'health'] as const) {
      for (const n of [2, 3, 4, 5, 6]) expect(optionsOf(fit({ goal, days: n })), `${goal}, ${n} days`).toEqual([])
    }
  })

  it('settles: a suggested week is not followed by another', () => {
    for (const goal of ['hypertrophy', 'strength', 'health'] as const) {
      for (const w of ['push push legs - pull - -', 'full full full - - - -', 'push pull - legs push - -']) {
        const f = week(w, { goal })
        const best = optionsOf(f).at(-1)
        if (!best) continue
        expect(optionsOf({ ...f, week: best.week, dayEdits: best.dayEdits }), `${goal}: ${w}`).toEqual([])
      }
    }
  })

  it('trains every main muscle at least twice when the current split misses some', () => {
    const [o] = optionsOf(week('push pull - legs push - -'))
    expect(o.reasons.join(' ')).toMatch(/Quads.*twice a week instead of once/)
  })

  it('follows the goal: more practice for strength, not for muscle growth', () => {
    const strength = optionsOf(fit({ goal: 'strength', days: 4 }))
    expect(strength).toHaveLength(1)
    expect(strength[0].reasons.join(' ')).toMatch(/three times a week instead of twice/)
    expect(strength[0].issues).toEqual([])
    expect(optionsOf(fit({ goal: 'hypertrophy', days: 4 }))).toEqual([])
  })

  it('keeps the number of lifting days and every other session', () => {
    for (const w of ['push push legs+hiit - pull stretch yoga', 'full full+cardio full balance - hiit -', 'lower+hiit lower+stretch upper - - - cardio']) {
      const f = week(w)
      const options = optionsOf(f)
      expect(options.length, w).toBeGreaterThan(0)
      for (const o of options) {
        expect(liftDays(o.week), w).toBe(liftDays(f.week!))
        for (const x of ['hiit', 'cardio', 'stretch', 'yoga', 'balance'] as const) expect(count(o.week, x), `${w}: ${x}`).toBe(count(f.week!, x))
        // Stretch focus is saved per weekday, so stretching must not move.
        o.week.forEach((d, i) => expect(d.includes('stretch')).toBe(f.week![i].includes('stretch')))
        expect(o.reasons.length).toBeGreaterThan(0)
        expect(o.changed).toEqual(o.week.flatMap((d, i) => (d.join() !== f.week![i].join() ? [i] : [])))
      }
    }
  })

  it('moves intervals off leg days', () => {
    const [o] = optionsOf(week('upper lower+hiit - upper lower - stretch'))
    expect(o.newSplit).toBe(false)
    expect(o.week.some((d) => d.includes('hiit') && d.includes('lower'))).toBe(false)
    expect(o.reasons).toContain('Intervals no longer share a day with leg work.')
  })

  it('gives a tip when the number of days is the limit, and stays out of a program you follow', () => {
    expect(suggestWeeks(week('full - - - - - -'), base.profile, ctx())!.tip).toMatch(/second day/)
    expect(suggestWeeks(week('push pull legs push pull legs full'), base.profile, ctx())).toMatchObject({ options: [], tip: expect.stringMatching(/one day off/) })
    expect(suggestWeeks(week('stretch - yoga - - - -'), base.profile, ctx())).toBeNull()
    expect(suggestWeeks(fit({ customProgram: { data: { weeks: [] }, week: 0 } as unknown as FitnessSettings['customProgram'] }), base.profile, ctx())).toBeNull()
  })

  it('does not change the settings it is given', () => {
    const f = week('push push legs - pull - -', { dayEdits: { 1: { add: ['curl'] } } })
    const copy = structuredClone(f)
    optionsOf(f)
    expect(f).toEqual(copy)
  })
})

describe('exercise changes when days move', () => {
  const edit = { add: ['curl'] }
  it('stay when the day keeps its lifts, and move with them when it does not', () => {
    expect(moveDayEdits(days('push push legs - pull - -'), days('push pull legs - push - -'), { 0: edit, 1: { remove: ['bench'] } }))
      .toEqual({ edits: { 0: edit, 4: { remove: ['bench'] } }, dropped: 0 })
  })
  it('are dropped and counted when those lifts are gone', () => {
    expect(moveDayEdits(days('push - legs - - - -'), days('full - full - - - -'), { 0: edit, 2: { add: [] } })).toEqual({ edits: {}, dropped: 1 })
  })
})

describe('hints while choosing a day', () => {
  const f = week('push - legs - - - -')
  const loads = analyzeWeek(buildProgram(f, base.profile), ctx())
  const windows = recoveryWindows(ctx())
  const hint = (part: DayPart, day: number) => partHint(part, day, weekLayout(f), loads, windows)
  it('warn about the day before and the day after', () => {
    expect(hint('push', 1)).toMatchObject({ when: 'before', text: expect.stringMatching(/Chest.*still recovering from Mon/) })
    expect(hint('legs', 1)).toMatchObject({ when: 'after', text: expect.stringMatching(/Quads.*trained again on Wed/) })
    expect(hint('hiit', 2)).toMatchObject({ when: 'same' })
  })
  it('stay quiet when nothing clashes', () => {
    expect(hint('pull', 1)).toBeNull()
    expect(hint('push', 4)).toBeNull()
    expect(hint('hiit', 5)).toBeNull()
    expect(hint('stretch', 1)).toBeNull()
  })
})

describe('claims', () => {
  it('cite sources that exist', () => {
    for (const c of [...Object.values(PLAN_CLAIMS), ...Object.values(FREQUENCY_CLAIMS)]) {
      expect(c.sources.length).toBeGreaterThan(0)
      for (const id of c.sources) expect(SOURCES[id], id).toBeTruthy()
    }
  })
})

describe('every lifting day has exercises', () => {
  // Low weekly targets spread over many days used to leave whole sessions empty.
  it('for every goal, level, split and number of days', () => {
    for (const goal of ['hypertrophy', 'recomp', 'strength', 'health'] as const) {
      for (const experience of ['new', 'some', 'advanced'] as const) {
        for (const layout of [undefined, 'full', 'upper_lower', 'ppl'] as const) {
          for (const n of [2, 3, 4, 5, 6]) {
            const program = buildProgram(fit({ goal, experience, layout, days: n }), base.profile)
            for (const s of program.sessions) expect(s.exercises.length, `${goal} ${experience} ${layout} ${n} days, ${s.name}`).toBeGreaterThan(0)
          }
        }
      }
    }
  })
  it('and a beginner training for health works each main muscle twice a week', () => {
    const program = buildProgram(fit({ goal: 'health', experience: 'new', days: 3 }), base.profile)
    for (const m of ['chest', 'back', 'quads', 'hamstrings', 'glutes'] as const) {
      expect(program.weekly[m].sets, m).toBeGreaterThanOrEqual(program.weekly[m].target)
      expect(program.sessions.filter((s) => s.exercises.some((x) => x.exercise.primary.includes(m))).length, m).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('core as its own choice', () => {
  const abs = (f: FitnessSettings) => buildProgram(f, base.profile).sessions.map((s) => s.exercises.filter((x) => x.exercise.primary[0] === 'abs').length)
  it('adds core work to an upper day, or makes a session of its own', () => {
    expect(abs(week('upper - upper - - - -'))).toEqual([0, 0])
    for (const goal of ['hypertrophy', 'health'] as const) for (const experience of ['new', 'advanced'] as const) {
      expect(Math.min(...abs(week('upper+core core upper+core core - core -', { goal, experience })))).toBeGreaterThan(0)
    }
  })
  it('survives trimming to a short session', () => {
    expect(Math.min(...abs(week('full - upper+legs+core - - - -', { sessionMin: 30, priorities: ['chest'], experience: 'advanced' })).slice(1))).toBeGreaterThan(0)
  })
  it('stays on its day in suggested weeks and does not count as a full lifting day', () => {
    const f = week('upper+core upper - core - - -', { priorities: ['abs', 'chest'] })
    const options = optionsOf(f)
    expect(options.length).toBeGreaterThan(0)
    for (const o of options) {
      expect(o.week.map((d) => d.includes('core'))).toEqual(f.week!.map((d) => d.includes('core')))
      expect(o.week.filter((d) => d.some((x) => isLiftDay(x) && x !== 'core'))).toHaveLength(2)
    }
    expect(suggestWeeks(week('core - - - - - -'), base.profile, ctx())).toBeNull()
  })
})
