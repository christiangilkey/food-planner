import { describe, expect, it } from 'vitest'
import { STRIKE_ARTS, STRIKE_CLAIMS, STRIKE_PHASES, STRIKE_SAFETY, STRIKE_TYPES } from '../data/striking'
import { SOURCES } from '../data/sources'
import { ACCESS, EQUIPMENT, isLift, type DayPart, type EquipmentId } from '../data/training'
import { defaultState } from './store'
import type { FitnessSettings, Profile, StrikeType } from '../types'
import { sanitizeBackup } from './backup'
import { parseCustomProgram, programFor, swapsOf, withEdits, withSwaps } from './customProgram'
import { searchExercises } from './exerciseSearch'
import { analyzeWeek, loadContext } from './muscleLoad'
import { monday, strikeWeek } from './striking'
import { addableFor, buildProgram, liftsOf, whyNot, type Session } from './training'
import { strikePlan } from './weekPlan'

const base = defaultState()
const NOW = new Date(2026, 11, 26)
const person = (x: Partial<Profile> = {}): Profile => ({ ...base.profile, ...x })
const fit = (x: Partial<FitnessSettings> = {}): FitnessSettings => ({ ...base.fitness, enabled: true, experience: 'some', ...x })
const gear = (equipment: EquipmentId[]) => ({ places: [{ id: 'here', name: 'Here', equipment }], place: 'here' })
const ALL = EQUIPMENT.map((e) => e.id)
const days = (...d: DayPart[][]) => ({ layout: 'custom' as const, week: [...d, ...Array.from({ length: 7 - d.length }, (): DayPart[] => [])] })
const inWeek = (n: number) => ({ striking: { start: monday(NOW, 1 - n) } })
const ids = (s?: Session) => s?.blocks.filter((b) => b.strike).flatMap((b) => b.items.map((x) => x.exercise.id)) ?? []

describe('pulldowns', () => {
  it('finds the cable lat pulldown however it is typed', () => {
    for (const q of ['cable lat pull downs', 'lat pulldown', 'pull down', 'pull-down', 'Pulldowns', 'cable pulldown', 'lat pull', 'pulldown cable']) {
      expect(searchExercises(q).slice(0, 4).map((e) => e.id), q).toContain('pulldown')
    }
    expect(searchExercises('pull downs').map((e) => e.id)).toEqual(expect.arrayContaining(['pulldown', 'pulldown_close', 'pulldown_single', 'band_pulldown']))
  })

  it('searches by muscle and equipment too, and nonsense finds nothing', () => {
    expect(searchExercises('upper chest').map((e) => e.id)).toContain('low_high_fly')
    expect(searchExercises('kettlebell').map((e) => e.id)).toContain('kb_swing')
    expect(searchExercises('flyes').map((e) => e.id)).toContain('cable_fly')
    expect(searchExercises('zzzz')).toEqual([])
    expect(searchExercises('  ')).toEqual([])
  })

  it('offers all three with a cable machine', () => {
    const f = fit(gear(['lat_machine']))
    const s = buildProgram(f, person()).sessions[0]
    const on = [...s.exercises.map((x) => x.exercise.id), ...addableFor(s, f, person()).strength.map((e) => e.id)]
    expect(on).toEqual(expect.arrayContaining(['pulldown', 'pulldown_close', 'pulldown_single']))
  })
})

const FILE = {
  name: 'Mine', weeks: 6,
  exercises: [{ id: 'my_hinge', name: 'My hinge', primary: ['hamstrings'] }],
  days: [{ name: 'Day A', weekday: 0, groups: [{ label: '1', items: [{ id: 'cable_row', phases: [{ from: 1, to: 6, sets: 3, reps: '10' }] }, { id: 'my_hinge', phases: [{ from: 1, to: 6, sets: 2, reps: '8' }] }] }], cooldown: 'Easy walk' }],
}
const loaded = (extra: object = {}) => ({ customProgram: parseCustomProgram({ data: FILE, week: 2, ...extra })! })

describe('your own changes to a loaded program', () => {
  it('adds, removes and swaps, without touching your normal plan', () => {
    let f = fit({ ...gear(ALL), ...loaded(), dayEdits: { 0: { add: ['plank'] } } })
    f = { ...f, ...withEdits(f, { 0: { add: ['pulldown'], remove: ['my_hinge'] } }) }
    f = { ...f, ...withSwaps(f, { ...swapsOf(f), cable_row: 'db_row' }) }
    const s = programFor(f, person(), NOW).sessions[0]
    expect(s.exercises.map((x) => x.exercise.id)).toEqual(['db_row', 'pulldown'])
    expect(s.exercises[0]).toMatchObject({ swappedFrom: 'cable_row', sets: 3, reps: '10' })
    expect(s.exercises[1].added).toBe(true)
    // The written cool-down stays, and the normal plan's own edit doesn't leak in.
    expect(s.blocks.map((b) => b.title)).toContain('Easy walk')
    expect(f.dayEdits).toEqual({ 0: { add: ['plank'] } })
    expect(f.swaps).toBeUndefined()
  })

  it('checks saved changes like the rest of the file', () => {
    const c = parseCustomProgram({ data: FILE, week: 1, edits: { 0: { add: ['pulldown', 'nope', 'my_hinge'], remove: ['my_hinge', 5] }, 9: { add: ['pulldown'] }, x: 1 }, swaps: { cable_row: 'db_row', nope: 'db_row', my_hinge: 'nope', pulldown: 'toString' } })!
    expect(c.edits).toEqual({ 0: { add: ['pulldown'], remove: ['my_hinge'] } })
    expect(c.swaps).toEqual({ cable_row: 'db_row' })
    expect(parseCustomProgram({ data: FILE, week: 1 })).not.toHaveProperty('edits')
  })

  it('keeps the program as it was when nothing is changed', () => {
    const s = programFor(fit({ ...gear(ALL), ...loaded() }), person(), NOW).sessions
    expect(s).toHaveLength(1)
    expect(s[0].minutes).toBe(Math.round(5 * 1.5) + 10)
  })

  it('shows boxing and Muay Thai days next to it', () => {
    const f = fit({ ...gear(ALL), ...loaded(), ...days(['boxing'], [], ['muaythai']), strikeType: { 0: { boxing: 'speed' }, 2: { muaythai: 'power' } } })
    const p = programFor(f, person(), NOW)
    expect(p.sessions.map((s) => s.weekday)).toEqual([0, 2])
    expect(p.sessions[0].name).toBe('Day A + Boxing')
    expect(p.sessions[0].exercises.map((x) => x.exercise.id)).toEqual(['cable_row', 'my_hinge'])
    expect(ids(p.sessions[0])).toContain('bag_punch')
    expect(ids(p.sessions[1])).toContain('bag_kick')
  })
})

describe('the 8-week plan', () => {
  it('counts weeks from its first Monday and goes round again', () => {
    expect(monday(NOW)).toBe('2026-12-21')
    expect(monday(new Date(2026, 11, 27))).toBe('2026-12-21')
    expect(strikeWeek('2026-12-21', NOW)).toEqual({ week: 1, round: 1 })
    expect(strikeWeek('2026-12-14', NOW)).toEqual({ week: 2, round: 1 })
    expect(strikeWeek(monday(NOW, -7), NOW)).toEqual({ week: 8, round: 1 })
    expect(strikeWeek(monday(NOW, -8), NOW)).toEqual({ week: 1, round: 2 })
    expect(strikeWeek('2027-02-01', NOW)).toEqual({ week: 1, round: 1 })
    expect(strikeWeek(undefined, NOW)).toEqual({ week: 1, round: 1 })
    // Across the clock change in spring.
    expect(strikeWeek('2026-03-02', new Date(2026, 2, 9))).toEqual({ week: 2, round: 1 })
  })

  it('covers weeks 1 to 8 without gaps', () => {
    expect(STRIKE_PHASES.flatMap((x) => Array.from({ length: x.to - x.from + 1 }, (_, i) => x.from + i))).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('cites sources that exist', () => {
    for (const c of [...Object.values(STRIKE_CLAIMS), ...STRIKE_SAFETY]) for (const id of c.sources) expect(SOURCES[id], id).toBeDefined()
  })
})

describe('boxing and Muay Thai sessions', () => {
  it('always have work that fits, for every type, week and kind of equipment', () => {
    const people: [string, Partial<FitnessSettings>, Partial<Profile>][] = [
      ['plain', {}, {}], ['new', { experience: 'new' }, {}],
      ['heart', { limitations: ['heart'] }, {}], ['wrist', { limitations: ['elbow_wrist'] }, {}], ['knee', { limitations: ['knee', 'hip'] }, {}], ['spine', { limitations: ['lower_back', 'spine_fracture', 'osteoporosis'] }, {}], ['eye', { limitations: ['eye', 'hernia', 'floor'] }, {}], ['balance', { limitations: ['balance'] }, {}],
      ['pregnant', {}, { meds: { ...base.profile.meds, pregnant: true } }], ['bp', {}, { conditions: ['hypertension'] }],
    ]
    const places: EquipmentId[][] = [ALL, ...ACCESS.map((a) => a.equipment), ['heavy_bag'], ['bands']]
    for (const [who, fx, px] of people) for (const place of places) for (const art of STRIKE_ARTS) for (const { id: type } of STRIKE_TYPES[art]) for (const n of [1, 4, 6, 8]) {
      const f = fit({ ...gear(place), ...fx, ...inWeek(n), ...days([art], [], [art]), strikeType: { 0: { [art]: type }, 2: { [art]: type } } })
      const p = person(px)
      for (const s of buildProgram(f, p, NOW).sessions) {
        const at = `${who} ${art} ${type} week ${n} with ${place.length} items, day ${s.weekday}`
        const block = s.blocks.find((b) => b.kind === art)!
        expect(block, at).toBeDefined()
        expect(block.items.length, at).toBeGreaterThan(0)
        for (const x of block.items) {
          expect(whyNot(x.exercise, f, p), `${at}: ${x.exercise.id}`).toBeNull()
          expect([x.reps, x.hold, x.note, x.label].join(' | '), at).not.toMatch(/undefined|NaN|× \d+ × /)
        }
        expect(block.minutes, at).toBeGreaterThanOrEqual(6)
        expect(block.minutes, at).toBeLessThanOrEqual(65)
        const keys = block.items.map((x) => `${x.exercise.id}-${x.label ?? ''}`)
        expect(new Set(keys).size, at).toBe(keys.length)
      }
    }
  })

  it('follows the trial doses for punch power and bag bursts', () => {
    const f = fit({ ...gear(ALL), ...inWeek(4), ...days(['boxing'], [], ['boxing'], [], ['boxing']), strikeType: { 0: { boxing: 'power' }, 2: { boxing: 'power' }, 4: { boxing: 'speed' } } })
    const [a, b, c] = buildProgram(f, person(), NOW).sessions
    const heavy = a.blocks[0].items.find((x) => x.exercise.id === 'trap_deadlift')!
    expect(heavy).toMatchObject({ sets: 4, reps: '5', rest: '3 min' })
    expect(ids(a)).toEqual(expect.arrayContaining(['broad_jump', 'mb_punch_throw', 'landmine_punch']))
    expect(ids(b)).toEqual(expect.arrayContaining(['lateral_lunge', 'lateral_bound', 'mb_side_throw', 'iso_punch']))
    expect(c.blocks[0].items.find((x) => x.interval)!.interval).toMatchObject({ reps: 14, sets: 3, workSec: 3, restSec: 10, setRestSec: 60 })
  })

  it('gets heavier, then easier in week 8', () => {
    const sets = [1, 4, 8].map((n) => {
      const s = buildProgram(fit({ ...gear(ALL), ...inWeek(n), ...days(['muaythai']) }), person(), NOW).sessions[0]
      return s.blocks[0].items.filter((x) => isLift(x.exercise) && x.exercise.compound)[0].sets
    })
    expect(sets).toEqual([3, 4, 2])
  })

  it('uses the day’s own leg lifts as the heavy part', () => {
    const f = fit({ ...gear(ALL), ...inWeek(4), ...days(['legs', 'boxing']) })
    const s = buildProgram(f, person(), NOW).sessions[0]
    const block = s.blocks.find((b) => b.kind === 'boxing')!
    expect(block.items.some((x) => isLift(x.exercise) && x.exercise.compound && ['quads', 'hamstrings', 'glutes'].includes(x.exercise.primary[0]))).toBe(false)
    expect(block.strike!.note).toMatch(/leg lifts/)
  })

  it('shares one warm-up and one heavy lift when both are on a day', () => {
    const f = fit({ ...gear(ALL), ...inWeek(4), ...days(['boxing', 'muaythai']) })
    const items = buildProgram(f, person(), NOW).sessions[0].blocks.flatMap((b) => b.items)
    expect(items.filter((x) => x.label?.startsWith('Warm-up'))).toHaveLength(1)
    expect(items.filter((x) => x.exercise.compound && ['quads', 'hamstrings', 'glutes'].includes(x.exercise.primary[0]))).toHaveLength(1)
    expect(new Set(items.map((x) => x.exercise.id)).size).toBe(items.length)
  })

  it('leaves out all-out work with a heart condition or in pregnancy', () => {
    for (const [fx, px] of [[{ limitations: ['heart' as const] }, {}], [{}, { meds: { ...base.profile.meds, pregnant: true } }]] as [Partial<FitnessSettings>, Partial<Profile>][]) {
      for (const type of ['power', 'speed', 'rounds'] as StrikeType[]) {
        const s = buildProgram(fit({ ...gear(ALL), ...fx, ...days(['boxing']), strikeType: { 0: { boxing: type } } }), person(px), NOW).sessions[0]
        expect(ids(s)).toEqual(['shadow_box'])
        expect(s.blocks[0].items[0].note).toMatch(/pace you can talk at/)
      }
    }
  })

  it('counts its heavy lifts toward weekly sets and recovery', () => {
    const f = fit({ ...gear(ALL), ...inWeek(4), ...days(['boxing'], ['lower']) })
    const p = buildProgram(f, person(), NOW)
    expect(liftsOf(p.sessions[0]).some((x) => x.exercise.id === 'trap_deadlift')).toBe(true)
    expect(p.weekly.glutes.sets).toBeGreaterThan(buildProgram({ ...f, ...days([], ['lower']) }, person(), NOW).weekly.glutes.sets)
    const tue = analyzeWeek(p, { ...loadContext({ fitness: f, liftLog: [] }, NOW), todayWeekday: -1 }).get(1)!
    expect(tue.muscles.glutes.carry).toBeGreaterThan(0)
  })

  it('honours your swaps and removals', () => {
    const f = fit({ ...gear(ALL), ...inWeek(4), ...days(['muaythai']), swaps: { split_jump: 'broad_jump' }, dayEdits: { 0: { remove: ['teep'], add: ['band_punch'] } } })
    const s = buildProgram(f, person(), NOW).sessions[0]
    expect(ids(s)).toContain('broad_jump')
    expect(ids(s)).not.toContain('split_jump')
    expect(ids(s)).not.toContain('teep')
    expect(s.blocks.flatMap((b) => b.items).find((x) => x.exercise.id === 'band_punch')?.added).toBe(true)
  })
})

describe('saved settings', () => {
  it('keep known session types and a real start date, and drop the rest', () => {
    const load = (x: object) => sanitizeBackup({ ...base, fitness: { ...base.fitness, ...x } }, base).fitness
    expect(load({ strikeType: { 0: { boxing: 'power', muaythai: 'nope' }, 2: { muaythai: 'rounds', chess: 'speed' }, 9: { boxing: 'power' }, 3: 'power' }, striking: { start: '2026-12-21' } }))
      .toMatchObject({ strikeType: { 0: { boxing: 'power' }, 2: { muaythai: 'rounds' } }, striking: { start: '2026-12-21' } })
    expect(load({ strikeType: { 9: { boxing: 'power' } }, striking: { start: 'soon' } })).toMatchObject({ strikeType: {}, striking: {} })
    expect(load({})).not.toHaveProperty('striking')
    expect(load({ layout: 'custom', week: days(['boxing', 'legs'], ['muaythai']).week }).week!.slice(0, 2)).toEqual([expect.arrayContaining(['boxing', 'legs']), ['muaythai']])
  })
})

describe('fitting it into the week', () => {
  it('uses the loaded program’s days, not the hidden normal plan', () => {
    const f = fit({ ...gear(ALL), ...loaded(), days: 6 })
    const plan = strikePlan(f, programFor(f, person(), NOW), 'both')
    const next = programFor({ ...f, layout: 'custom', week: plan.week, strikeType: plan.strikeType }, person(), NOW)
    expect(next.sessions.filter((s) => s.blocks.some((b) => b.strike)).map((s) => s.weekday).sort()).toEqual([...plan.power, plan.speed].sort())
    expect(next.sessions.length).toBeLessThan(7)
  })

  it('spaces power days 48 hours apart and keeps the lifting', () => {
    for (const n of [2, 3, 4, 5, 6]) for (const goal of ['punch', 'kick', 'both'] as const) {
      const f = fit({ ...gear(ALL), days: n })
      const program = buildProgram(f, person(), NOW)
      const plan = strikePlan(f, program, goal)
      const [a, b] = plan.power
      expect(Math.min(b - a, a + 7 - b), `${n} days ${goal}`).toBeGreaterThanOrEqual(2)
      expect(plan.power).not.toContain(plan.speed)
      expect(plan.week.flat().filter((x) => x === plan.arts[0])).toHaveLength(3)
      const next = buildProgram({ ...f, layout: 'custom', week: plan.week, strikeType: plan.strikeType }, person(), NOW)
      const lifts = (p: typeof next) => p.sessions.filter((s) => s.exercises.length).map((s) => s.weekday)
      expect(lifts(next)).toEqual(lifts(program))
      // Asking again gives the same answer instead of piling up.
      expect(strikePlan({ ...f, layout: 'custom', week: plan.week, strikeType: plan.strikeType }, next, goal).week).toEqual(plan.week)
    }
  })

  it('leaves a full rest day on a 3-day week', () => {
    const f = fit({ ...gear(ALL), days: 3 })
    expect(strikePlan(f, buildProgram(f, person(), NOW), 'both').week.some((d) => !d.length)).toBe(true)
  })
})
