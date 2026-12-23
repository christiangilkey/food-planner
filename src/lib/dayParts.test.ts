import { describe, expect, it } from 'vitest'
import { HEADS, MUSCLE_DAYS, MUSCLE_HEADS, TARGET_CLAIMS, type DayPart, type Muscle } from '../data/training'
import type { FitnessSettings } from '../types'
import { SOURCES } from '../data/sources'
import { sanitizeBackup } from './backup'
import { coveredBy, moveCardioTypes, setGroup, togglePart, tunable, withFocus } from './dayParts'
import { CARDIO_TYPES } from './running'
import { defaultState } from './store'
import { buildProgram, DAY_MUSCLES, dayMuscles, OBLIQUES } from './training'
import { suggestWeeks } from './weekPlan'

const base = defaultState()
const fit = (patch: Partial<FitnessSettings>): FitnessSettings => ({ ...base.fitness, enabled: true, access: 'gym', experience: 'some', goal: 'hypertrophy', layout: 'custom', ...patch })
const days = (s: string) => s.split(' ').map((d) => (d === '-' ? [] : d.split('+')) as DayPart[])
const ctx = { experience: 'some' as const, log: [], today: '2026-11-28', todayWeekday: 5 }

describe('choosing what a day holds', () => {
  it('adds and removes single muscles', () => {
    expect(togglePart(['chest'], 'triceps')).toEqual(['chest', 'triceps'])
    expect(togglePart(['chest', 'triceps'], 'chest')).toEqual(['triceps'])
  })
  it('a category takes in the muscles it covers and keeps the others', () => {
    expect(togglePart(['chest', 'core', 'stretch'], 'upper')).toEqual(['upper', 'core', 'stretch'])
    expect(coveredBy(['upper'], 'chest')).toBe('upper')
    expect(coveredBy(['upper'], 'abs')).toBeUndefined()
  })
  it('taking a muscle out of a category leaves the rest of it', () => {
    const day = togglePart(['upper', 'cardio'], 'triceps')
    expect(day).toEqual(['chest', 'back', 'shoulders', 'biceps', 'cardio'])
    expect(togglePart(['full'], 'abs')).toHaveLength(MUSCLE_DAYS.length - 1)
  })
  it('full body replaces other lifting, and is replaced by it', () => {
    expect(togglePart(['push', 'calves', 'yoga'], 'full')).toEqual(['full', 'yoga'])
    expect(togglePart(['full', 'yoga'], 'push')).toEqual(['push', 'yoga'])
  })
  it('swaps one of a group for another', () => {
    expect(setGroup(['push', 'cardio'], ['cardio', 'hiit'], 'hiit')).toEqual(['push', 'hiit'])
    expect(setGroup(['push', 'stretch', 'yoga'], ['stretch', 'yoga'], null)).toEqual(['push'])
  })
})

describe('days built from single muscles', () => {
  it('always train every muscle picked, and only those', () => {
    for (const goal of ['hypertrophy', 'strength', 'health'] as const) for (const experience of ['new', 'advanced'] as const) for (const sessionMin of [30, 75]) {
      const week = days('chest+triceps back+biceps+core - quads+calves shoulders+triceps+core hamstrings+glutes -')
      for (const s of buildProgram(fit({ goal, experience, sessionMin, week }), base.profile).sessions) {
        const direct = new Set(s.exercises.flatMap((x) => x.exercise.primary))
        const asked = dayMuscles(week[s.weekday] as never)
        for (const m of asked) expect(direct.has(m), `${goal} ${experience} ${sessionMin} ${s.name}: ${m}`).toBe(true)
        for (const x of s.exercises) expect(asked, `${s.name}: ${x.exercise.id}`).toContain(x.exercise.primary[0] as Muscle)
      }
    }
  })
  it('every muscle has its own choice', () => {
    expect([...new Set(MUSCLE_DAYS.map((m) => DAY_MUSCLES[m.id][0]))].sort()).toEqual([...DAY_MUSCLES.full].sort())
  })
  it('abs, obliques and core pick the matching exercises', () => {
    for (const goal of ['hypertrophy', 'health'] as const) for (const access of ['gym', 'bodyweight'] as const) for (const sessionMin of [30, 75]) {
      const kinds = buildProgram(fit({ goal, access, sessionMin, week: days('abs obliques core upper+core chest+obliques full+core -') }), base.profile).sessions
        .map((s) => new Set(s.exercises.filter((x) => x.exercise.primary[0] === 'abs').map((x) => (OBLIQUES.includes(x.exercise.id) ? 'obliques' : 'abs'))))
      expect(kinds.map((k) => [...k].sort().join('+')), `${goal} ${access} ${sessionMin}`).toEqual(['abs', 'obliques', 'abs+obliques', 'abs+obliques', 'obliques', 'abs+obliques'])
    }
  })
  it('core covers abs and obliques, and either can be taken out', () => {
    expect(togglePart(['core'], 'abs')).toEqual(['obliques'])
    expect(togglePart(['abs', 'obliques', 'chest'], 'core')).toEqual(['core', 'chest'])
    expect(togglePart(['full'], 'core')).toEqual(['full', 'core'])
  })
  it('get rest suggestions too', () => {
    const f = fit({ week: days('chest+triceps chest+shoulders - back+biceps quads+hamstrings+glutes - -') })
    expect(suggestWeeks(f, base.profile, ctx)!.options.length).toBeGreaterThan(0)
  })
})

describe('type of cardio', () => {
  const block = (patch: Partial<FitnessSettings>) => buildProgram(fit({ week: days('cardio - - - - - -'), ...patch }), base.profile).sessions[0].blocks[0]
  it('sets the session for that day', () => {
    const ids = { easy: 'jog', long: 'jog', walk: 'brisk_walk', stairs: 'stair_climb', bike: 'steady_bike', row: 'steady_row' }
    for (const [type, id] of Object.entries(ids)) {
      const b = block({ cardioType: { 0: type as keyof typeof ids }, run: { level: 'regular' } as FitnessSettings['run'] })
      expect(b.items.map((x) => x.exercise.id), type).toContain(id)
      expect(b.minutes).toBeGreaterThan(5)
    }
    expect(block({ cardioType: { 0: 'tempo' }, run: { level: 'regular' } as FitnessSettings['run'] }).title).toBe('Cardio: tempo')
  })
  it('follows its session to another day', () => {
    expect(moveCardioTypes(days('cardio - legs+cardio - - - -'), days('cardio - legs - - cardio -'), { 0: 'bike', 2: 'row', 4: 'walk' })).toEqual({ 0: 'bike', 5: 'row' })
  })
  it('is checked when data is imported', () => {
    const s = structuredClone(base) as unknown as { fitness: Record<string, unknown> }
    s.fitness.cardioType = { 0: 'bike', 1: 'nope', 9: 'row' }
    expect(sanitizeBackup(s, base).fitness.cardioType).toEqual({ 0: 'bike' })
    expect(CARDIO_TYPES.map((x) => x.id)).toContain('bike')
  })
})

describe('yoga', () => {
  it('follows what the day is set to stretch', () => {
    const f = (focus?: FitnessSettings['stretchFocus']) => buildProgram(fit({ week: days('yoga - - - - - -'), stretchFocus: focus }), base.profile).sessions[0].blocks[0]
    expect(f().title).toBe('Yoga')
    const b = f({ 0: { regions: ['hamstrings'] } })
    expect(b.title).toMatch(/^Yoga · Hamstrings/)
    expect(b.items.some((x) => x.exercise.regions?.includes('hamstrings'))).toBe(true)
  })
})

describe('fine-tuning a day', () => {
  const plan = (week: string, liftFocus: FitnessSettings['liftFocus'], patch: Partial<FitnessSettings> = {}) =>
    buildProgram(fit({ week: days(week), liftFocus, ...patch }), base.profile).sessions[0].exercises
  it('every part of every muscle can be targeted at a gym, even in a short session', () => {
    for (const [m, heads] of Object.entries(MUSCLE_HEADS) as [Muscle, (typeof MUSCLE_HEADS)[Muscle]][]) for (const h of heads) {
      if (h === 'traps_lower') continue // needs suspension straps; the picker greys it out
      const xs = plan(`${m} - - - - - -`, { 0: { muscles: { [m]: { heads: [h] } } } }, { sessionMin: 30 })
      const hit = xs.find((x) => x.head === h)
      expect(hit, `${m}: ${h}`).toBeTruthy()
      expect(HEADS[hit!.exercise.id].prime).toContain(h)
    }
  })
  it('gives several parts an exercise each, inside a category too', () => {
    const xs = plan('upper - - - - - -', { 0: { muscles: { chest: { heads: ['pec_upper', 'pec_mid'] }, shoulders: { heads: ['delt_side', 'delt_rear'] } } } }, { sessionMin: 90 })
    expect(xs.map((x) => x.head).filter(Boolean).sort()).toEqual(['delt_rear', 'delt_side', 'pec_mid', 'pec_upper'])
    expect(new Set(xs.map((x) => x.exercise.id)).size).toBe(xs.length)
  })
  it('sets heavy or light work for the day, and a muscle can differ', () => {
    const top = (reps: string) => Math.max(...reps.match(/\d+/g)!.map(Number))
    const lifts = (xs: ReturnType<typeof plan>) => xs.filter((x) => !x.exercise.isometric)
    for (const x of lifts(plan('push - - - - - -', { 0: { fiber: 'fast' } }))) expect(top(x.reps), x.exercise.id).toBeLessThanOrEqual(10)
    for (const x of lifts(plan('push - - - - - -', { 0: { fiber: 'slow' } }))) expect(top(x.reps), x.exercise.id).toBeGreaterThanOrEqual(20)
    const mix = lifts(plan('push - - - - - -', { 0: { fiber: 'fast', muscles: { triceps: { fiber: 'slow' } } } }))
    expect(mix.filter((x) => x.for === 'triceps').every((x) => top(x.reps) >= 20)).toBe(true)
    expect(mix.filter((x) => x.for === 'chest').every((x) => top(x.reps) <= 10)).toBe(true)
  })
  it('keeps fast-twitch work lighter for beginners', () => {
    for (const x of plan('push - - - - - -', { 0: { fiber: 'fast' } }, { experience: 'new' })) if (!x.exercise.isometric) expect(Number(x.reps.match(/\d+/)![0])).toBeGreaterThanOrEqual(6)
  })
  it('changes nothing when nothing is set', () => {
    expect(plan('upper - - - - - -', {})).toEqual(plan('upper - - - - - -', undefined))
    expect(withFocus({ 0: { fiber: 'fast' } }, 0, { fiber: 'mixed', muscles: { chest: { heads: [] } } })).toEqual({})
  })
  it('lists the muscles of the day, with core split when only one part is picked', () => {
    expect(tunable(['push']).map((x) => x.label)).toEqual(['Chest', 'Shoulders', 'Triceps'])
    expect(tunable(['core']).map((x) => x.label)).toEqual(['Core'])
    expect(tunable(['abs'])[0].heads).not.toContain('obliques')
    expect(tunable(['obliques'])).toEqual([{ muscle: 'abs', label: 'Obliques', heads: [] }])
  })
  it('moves with the day in a suggested week', () => {
    const f = fit({ week: days('push push legs - pull - -'), liftFocus: { 2: { fiber: 'fast' }, 4: { muscles: { back: { heads: ['lats'] } } } } })
    const o = suggestWeeks(f, base.profile, ctx)!.options.find((x) => !x.newSplit)!
    expect(o.droppedFocus).toBe(0)
    expect(o.liftFocus[o.week.findIndex((d) => d.includes('legs'))]).toEqual({ fiber: 'fast' })
    expect(o.liftFocus[o.week.findIndex((d) => d.includes('pull'))]).toEqual({ muscles: { back: { heads: ['lats'] } } })
  })
  it('is checked when data is imported, and cites real sources', () => {
    const s = structuredClone(base) as unknown as { fitness: Record<string, unknown> }
    s.fitness.liftFocus = { 0: { fiber: 'fast', muscles: { chest: { heads: ['pec_upper', 'lats', 'x'], fiber: 'nope' }, nope: { heads: ['lats'] } } }, 1: 'x', 8: { fiber: 'slow' } }
    expect(sanitizeBackup(s, base).fitness.liftFocus).toEqual({ 0: { fiber: 'fast', muscles: { chest: { heads: ['pec_upper'] } } } })
    for (const c of Object.values(TARGET_CLAIMS)) for (const id of c.sources) expect(SOURCES[id], id).toBeTruthy()
  })
})
