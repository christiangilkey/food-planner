import { describe, expect, it } from 'vitest'
import { EXERCISE_BY_ID } from '../data/training'
import { customWeek, exerciseFor, parseCustomProgram, parseProgram, programFor } from './customProgram'
import { defaultState } from './store'

/** A small made-up program: two app exercises with underscore ids, one custom move, a swap in week 3. */
const appIds = Object.keys(EXERCISE_BY_ID).filter((id) => id.includes('_')).slice(0, 2)
const [A, B] = appIds

const file = () => ({
  name: 'Test block',
  weeks: 4,
  notes: ['Go easy the first week.'],
  exercises: [{ id: 'wall-sit-hold', name: 'Wall sit', cue: 'Back flat on the wall.', primary: ['quads'], isometric: true }],
  days: [
    {
      name: 'Day two',
      weekday: 3,
      groups: [{ label: '1', items: [{ id: 'wall-sit-hold', phases: [{ from: 1, to: 4, sets: 2, hold: '40 s' }] }] }],
    },
    {
      name: 'Day one',
      weekday: 0,
      warmup: [{ id: 'wall-sit-hold', phases: [{ from: 1, to: 4, sets: 1, hold: '20 s' }] }],
      groups: [
        {
          label: '1',
          items: [
            { id: A, phases: [{ from: 1, to: 2, sets: 2, reps: '12' }, { from: 3, to: 4, sets: 3, reps: '10', use: 'wall-sit-hold' }] },
            { id: B, phases: [{ from: 1, to: 4, sets: 3, reps: '8' }] },
            { id: 'not-a-real-move', phases: [{ from: 1, to: 4, sets: 3, reps: '8' }] },
          ],
        },
      ],
      cooldown: 'Walk 10 min',
    },
  ],
})

describe('private program file', () => {
  it('needs at least two app exercises with underscore ids to test', () => {
    expect(appIds).toHaveLength(2)
  })

  it('rejects files that are not a program', () => {
    expect(parseProgram(null)).toBeNull()
    expect(parseProgram([])).toBeNull()
    expect(parseProgram({ name: 'x', weeks: 4 })).toBeNull()
    expect(parseProgram({ ...file(), name: '' })).toBeNull()
    expect(parseProgram({ ...file(), days: [{ name: 'Empty', weekday: 0, groups: [] }] })).toBeNull()
  })

  it('keeps app ids with underscores, drops unknown moves, sorts days by weekday', () => {
    const p = parseProgram(file())!
    expect(p.days.map((d) => d.weekday)).toEqual([0, 3])
    const ids = p.days[0].groups[0].items.map((s) => s.id)
    expect(ids).toEqual([A, B])
    expect(p.days[0].warmup).toHaveLength(1)
  })

  it('drops bad phases and steps that swap to an unknown move', () => {
    const f = file()
    f.days[1].groups[0].items[1].phases = [{ from: 3, to: 1, sets: 3, reps: '8' }]
    ;(f.days[1].groups[0].items[0].phases[1] as { use?: string }).use = 'nope-not-here'
    // Nothing usable is left in day one, so the whole day goes.
    const p = parseProgram(f)!
    expect(p.days.map((d) => d.name)).toEqual(['Day two'])
  })

  it('builds the week asked for, with the swap and the right dose', () => {
    const data = parseProgram(file())!
    const f = defaultState().fitness
    const w1 = customWeek({ data, week: 1 }, f)
    const day1 = w1.sessions[0]
    expect(w1.split).toContain('week 1 of 4')
    expect(day1.exercises.map((x) => x.exercise.id)).toEqual([A, B])
    expect(day1.exercises[0]).toMatchObject({ sets: 2, reps: '12', note: '1a' })
    expect(day1.blocks.map((b) => b.kind)).toEqual(['warmup', 'cooldown'])

    const w3 = customWeek({ data, week: 3 }, f).sessions[0]
    expect(w3.exercises[0]).toMatchObject({ sets: 3, reps: '10' })
    expect(w3.exercises[0].exercise.name).toBe('Wall sit')

    const hold = customWeek({ data, week: 1 }, f).sessions[1].exercises[0]
    expect(hold).toMatchObject({ hold: '40 s', rir: '—' })
  })

  it('finds custom exercises for the form guide', () => {
    const data = parseProgram(file())!
    expect(exerciseFor('wall-sit-hold', data)?.cue).toBe('Back flat on the wall.')
    expect(exerciseFor('wall-sit-hold')).toBeUndefined()
    expect(exerciseFor(A)).toBe(EXERCISE_BY_ID[A])
  })

  it('clamps the saved week and uses the app plan when nothing is loaded', () => {
    const saved = parseCustomProgram({ data: file(), week: 99 })!
    expect(saved.week).toBe(4)
    expect(parseCustomProgram({ data: { nope: 1 }, week: 1 })).toBeUndefined()

    const { fitness, profile } = defaultState()
    const f = { ...fitness, enabled: true }
    expect(programFor(f, profile).split).not.toContain('Test block')
    expect(programFor({ ...f, customProgram: saved }, profile).split).toBe('Test block · week 4 of 4')
  })
})
