import { describe, expect, it } from 'vitest'
import { EXERCISE_BY_ID } from '../data/training'
import { SOURCES } from '../data/sources'
import { analyzeWeek, CLAIMS, effortFactor, flagsFor, weekBalance, withSwap, type LoadContext } from './muscleLoad'
import { defaultState } from './store'
import { buildProgram } from './training'
import type { FitnessSettings, LiftEntry } from '../types'

const base = defaultState()
const fit = (patch: Partial<FitnessSettings>): FitnessSettings => ({ ...base.fitness, enabled: true, access: 'gym', experience: 'new', goal: 'hypertrophy', ...patch })
// Saturday 28 Nov 2026 (weekday 5); nothing planned that day in the default layouts.
const ctx = (patch: Partial<LoadContext> = {}): LoadContext => ({ experience: 'new', log: [], today: '2026-11-28', todayWeekday: 5, ...patch })
const flagsOf = (week: ReturnType<typeof analyzeWeek>) => [...week.values()].flatMap((d) => Object.values(d.muscles).flatMap((m) => m.flags))

describe('muscle load', () => {
  it('cites only sources the app has', () => {
    for (const c of Object.values(CLAIMS)) for (const id of c.sources) expect(SOURCES[id], id).toBeDefined()
  })

  it('reads reps in reserve as ranges', () => {
    expect(effortFactor('0–1')).toBe(1.25)
    expect(effortFactor('0–2')).toBe(1.1)
    expect(effortFactor('1–2')).toBe(1)
    expect(effortFactor('4–5')).toBe(0.85)
    expect(effortFactor('—')).toBe(1)
  })

  it('leaves the standard beginner plan alone: full body every other day', () => {
    const p = buildProgram(fit({ days: 3, layout: 'full' }), base.profile)
    expect(flagsOf(analyzeWeek(p, ctx()))).toEqual([])
  })

  it('flags full-body days back to back', () => {
    const p = buildProgram(fit({ days: 4, layout: 'full' }), base.profile)
    const tue = analyzeWeek(p, ctx()).get(1)!
    expect(Object.values(tue.muscles).some((m) => m.flags.some((f) => f.kind === 'recovery' && /Mon/.test(f.text)))).toBe(true)
  })

  it('shows which work you added when a muscle piles up in one session', () => {
    const f = fit({ days: 3, layout: 'full', dayEdits: { 0: { add: ['lateral', 'cable_lateral', 'band_lateral', 'machine_lateral', 'cable_y_raise'].filter((id) => EXERCISE_BY_ID[id]) } } })
    const mon = analyzeWeek(buildProgram(f, base.profile), ctx()).get(0)!
    const sh = mon.muscles.shoulders
    expect(sh.from.some((c) => c.added)).toBe(true)
    if (sh.sets > 8) expect(sh.flags.some((x) => x.kind === 'session' && /added or swapped in by you/.test(x.text))).toBe(true)
  })

  it('uses your log for today: heavy legs yesterday flags legs today', () => {
    const p = buildProgram(fit({ days: 3, layout: 'full' }), base.profile)
    const log: LiftEntry[] = [
      { date: '2026-11-29', exercise: 'squat', unit: 'lb', sets: Array.from({ length: 8 }, () => ({ weight: 185, reps: 8 })) },
    ]
    // Today is Monday 30 Nov; yesterday had 8 hard squat sets.
    const week = analyzeWeek(p, ctx({ log, today: '2026-11-30', todayWeekday: 0 }))
    const mon = week.get(0)!
    expect(mon.usesLog).toBe(true)
    expect(mon.muscles.quads.flags.some((f) => f.kind === 'recovery' && /yesterday/.test(f.text))).toBe(true)
  })

  it('flags a best set that keeps dropping', () => {
    const p = buildProgram(fit({ days: 3, layout: 'full' }), base.profile)
    const e = (date: string, weight: number): LiftEntry => ({ date, exercise: 'bench', unit: 'lb', sets: [{ weight, reps: 8 }] })
    const log = [e('2026-11-16', 200), e('2026-11-20', 185), e('2026-11-25', 170)]
    const chest = flagsOf(analyzeWeek(p, ctx({ log }))).filter((f) => f.muscle === 'chest' && f.kind === 'performance')
    expect(chest.length).toBeGreaterThan(0)
    expect(chest[0].level).toBe('over')
  })

  it('a swap moves the sets to the new exercise’s muscles', () => {
    const p = buildProgram(fit({ days: 3, layout: 'full' }), base.profile)
    const x = p.sessions[0].exercises.find((y) => y.exercise.primary.includes('chest'))!
    const swapped = withSwap(p, x.exercise.id, EXERCISE_BY_ID.lateral)
    expect(swapped.weekly.chest.sets).toBeLessThan(p.weekly.chest.sets)
    expect(swapped.weekly.shoulders.sets).toBeGreaterThan(p.weekly.shoulders.sets)
  })

  it('rates the week by muscle and points flagged exercises at the right rows', () => {
    const p = buildProgram(fit({ days: 4, layout: 'full' }), base.profile)
    const week = analyzeWeek(p, ctx())
    const bal = weekBalance(p, week)
    expect(bal).toHaveLength(10)
    expect(bal.some((b) => b.tone === 'watch' || b.tone === 'over')).toBe(true)
    const tue = week.get(1)!
    const rows = p.sessions.find((s) => s.weekday === 1)!.exercises.filter((x) => flagsFor(tue, x).length)
    expect(rows.length).toBeGreaterThan(0)
  })
})
