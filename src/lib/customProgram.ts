import { DAY_PART_LABEL, EXERCISE_BY_ID, isLift, MUSCLES, type Exercise, type Muscle } from '../data/training'
import type { DayEdit, FitnessSettings, Profile } from '../types'
import { addedLift, applyDayEdit, buildProgram, strikeBlocks, timeSession, weekLayout, weeklySets, weeklyTargets, whyNot, type Block, type PlannedExercise, type Program, type Session } from './training'

/**
 * A private program loaded from a file on the phone. Nothing here ships with the app:
 * the file is read once, checked, and kept only in this device's saved state.
 */

/** An exercise the app doesn't have, defined in the file. */
export interface ProgramExercise {
  id: string
  name: string
  cue?: string
  primary?: Muscle[]
  secondary?: Muscle[]
  /** A hold (plank, carry) rather than reps. */
  isometric?: boolean
  unilateral?: boolean
  compound?: boolean
}

/** What a step looks like for a run of weeks. */
export interface ProgramPhase {
  from: number
  to: number
  sets: number
  reps?: string
  hold?: string
  /** Use this exercise for these weeks instead of the step's own. */
  use?: string
}

export interface ProgramStep {
  id: string
  note?: string
  phases: ProgramPhase[]
}

export interface ProgramGroup {
  /** "1", "2"… shown as 1a, 1b. */
  label: string
  rest?: string
  items: ProgramStep[]
}

export interface ProgramDay {
  name: string
  /** 0 = Monday … 6 = Sunday. */
  weekday: number
  warmup?: ProgramStep[]
  groups: ProgramGroup[]
  cooldown?: string
}

export interface ProgramFile {
  name: string
  weeks: number
  notes?: string[]
  exercises?: ProgramExercise[]
  days: ProgramDay[]
}

export interface CustomProgram {
  data: ProgramFile
  week: number
  /** Your own changes while this program is loaded, kept apart from your normal plan's: by weekday, and swaps. */
  edits?: Record<string, DayEdit>
  swaps?: Record<string, string>
}

/* ---------- checking an untrusted file ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
const int = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : undefined
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : [])
const MUSCLE_IDS = new Set<string>(MUSCLES.map((m) => m.id))
const muscles = (v: unknown): Muscle[] | undefined => {
  const out = arr(v, 10).filter((m): m is Muscle => typeof m === 'string' && MUSCLE_IDS.has(m))
  return out.length ? out : undefined
}
const ID = /^[a-z0-9][a-z0-9_-]{0,60}$/

function phase(v: unknown, weeks: number): ProgramPhase | null {
  if (!isObj(v)) return null
  const from = int(v.from, 1, weeks)
  const to = int(v.to, 1, weeks)
  const sets = int(v.sets, 1, 20)
  if (from === undefined || to === undefined || sets === undefined || to < from) return null
  const reps = text(v.reps, 20)
  const hold = text(v.hold, 20)
  if (!reps && !hold) return null
  const use = text(v.use, 61)
  return { from, to, sets, ...(reps ? { reps } : {}), ...(hold ? { hold } : {}), ...(use && ID.test(use) ? { use } : {}) }
}

function step(v: unknown, weeks: number): ProgramStep | null {
  if (!isObj(v)) return null
  const id = text(v.id, 61)
  if (!id || !ID.test(id)) return null
  const phases = arr(v.phases, 12).map((p) => phase(p, weeks)).filter((p): p is ProgramPhase => !!p)
  if (!phases.length) return null
  const note = text(v.note, 160)
  return { id, phases, ...(note ? { note } : {}) }
}

function exercise(v: unknown): ProgramExercise | null {
  if (!isObj(v)) return null
  const id = text(v.id, 61)
  const name = text(v.name, 80)
  if (!id || !ID.test(id) || !name) return null
  const cue = text(v.cue, 400)
  const primary = muscles(v.primary)
  const secondary = muscles(v.secondary)
  return {
    id, name,
    ...(cue ? { cue } : {}),
    ...(primary ? { primary } : {}),
    ...(secondary ? { secondary } : {}),
    ...(v.isometric === true ? { isometric: true } : {}),
    ...(v.unilateral === true ? { unilateral: true } : {}),
    ...(v.compound === true ? { compound: true } : {}),
  }
}

/** Checks a loaded file. Returns null when it isn't a usable program. */
export function parseProgram(v: unknown): ProgramFile | null {
  if (!isObj(v)) return null
  const name = text(v.name, 80)
  const weeks = int(v.weeks, 1, 52)
  if (!name || !weeks) return null
  const exercises = arr(v.exercises, 200).map(exercise).filter((e): e is ProgramExercise => !!e)
  const known = new Set([...Object.keys(EXERCISE_BY_ID), ...exercises.map((e) => e.id)])
  const usable = (s: ProgramStep) => known.has(s.id) && s.phases.every((p) => !p.use || known.has(p.use))
  const days: ProgramDay[] = []
  for (const d of arr(v.days, 7)) {
    if (!isObj(d)) continue
    const dayName = text(d.name, 60)
    const weekday = int(d.weekday, 0, 6)
    if (!dayName || weekday === undefined || days.some((x) => x.weekday === weekday)) continue
    const groups: ProgramGroup[] = []
    for (const g of arr(d.groups, 12)) {
      if (!isObj(g)) continue
      const items = arr(g.items, 6).map((s) => step(s, weeks)).filter((s): s is ProgramStep => !!s && usable(s))
      if (!items.length) continue
      const rest = text(g.rest, 20)
      groups.push({ label: text(g.label, 4) ?? String(groups.length + 1), items, ...(rest ? { rest } : {}) })
    }
    if (!groups.length) continue
    const warmup = arr(d.warmup, 12).map((s) => step(s, weeks)).filter((s): s is ProgramStep => !!s && usable(s))
    const cooldown = text(d.cooldown, 160)
    days.push({ name: dayName, weekday, groups, ...(warmup.length ? { warmup } : {}), ...(cooldown ? { cooldown } : {}) })
  }
  if (!days.length) return null
  const notes = arr(v.notes, 10).map((n) => text(n, 200)).filter((n): n is string => !!n)
  return { name, weeks, days: days.sort((a, b) => a.weekday - b.weekday), ...(exercises.length ? { exercises } : {}), ...(notes.length ? { notes } : {}) }
}

/** Checks saved state: the file, plus a week inside it. */
export function parseCustomProgram(v: unknown): CustomProgram | undefined {
  if (!isObj(v)) return undefined
  const data = parseProgram(v.data)
  if (!data) return undefined
  const known = new Set([...Object.keys(EXERCISE_BY_ID), ...(data.exercises ?? []).map((e) => e.id)])
  const ids = (x: unknown) => arr(x, 40).filter((id): id is string => typeof id === 'string' && known.has(id))
  const edits: Record<string, DayEdit> = {}
  if (isObj(v.edits)) {
    for (const k of ['0', '1', '2', '3', '4', '5', '6']) {
      const e = v.edits[k]
      if (!isObj(e)) continue
      const add = ids(e.add).filter((id) => EXERCISE_BY_ID[id])
      const remove = ids(e.remove)
      if (add.length || remove.length) edits[k] = { ...(add.length ? { add } : {}), ...(remove.length ? { remove } : {}) }
    }
  }
  const swaps = isObj(v.swaps)
    ? Object.fromEntries(Object.entries(v.swaps).filter((x): x is [string, string] => known.has(x[0]) && typeof x[1] === 'string' && Object.hasOwn(EXERCISE_BY_ID, x[1])).slice(0, 100))
    : {}
  return {
    data, week: int(v.week, 1, data.weeks) ?? 1,
    ...(Object.keys(edits).length ? { edits } : {}),
    ...(Object.keys(swaps).length ? { swaps } : {}),
  }
}

/* ---------- turning it into the week ---------- */

/** The app's own exercise, or the one the file defines. */
export function exerciseFor(id: string, data?: ProgramFile): Exercise | undefined {
  const own = EXERCISE_BY_ID[id]
  if (own) return own
  const x = data?.exercises?.find((e) => e.id === id)
  if (!x) return undefined
  return {
    id: x.id,
    name: x.name,
    gear: [],
    primary: x.primary ?? [],
    secondary: x.secondary ?? [],
    compound: x.compound ?? false,
    cue: x.cue ?? '',
    ...(x.isometric ? { isometric: true } : {}),
    ...(x.unilateral ? { unilateral: true } : {}),
  }
}

const phaseFor = (s: ProgramStep, week: number) => s.phases.find((p) => p.from <= week && week <= p.to)

function planned(s: ProgramStep, week: number, data: ProgramFile, rest: string, label?: string): PlannedExercise | null {
  const p = phaseFor(s, week)
  if (!p) return null
  const exercise = exerciseFor(p.use ?? s.id, data)
  if (!exercise) return null
  const dose = p.reps ?? p.hold ?? ''
  const note = [label, s.note].filter(Boolean).join(' · ')
  return {
    exercise,
    sets: p.sets,
    reps: dose,
    rir: rest === '—' || (p.hold && !p.reps) ? '—' : '1–2',
    rest,
    ...(p.hold ? { hold: p.hold } : {}),
    ...(note ? { note } : {}),
  }
}

function session(d: ProgramDay, week: number, data: ProgramFile): Session {
  const exercises: PlannedExercise[] = []
  for (const g of d.groups) {
    const letters = g.items.length > 1
    g.items.forEach((s, i) => {
      const x = planned(s, week, data, g.rest ?? '30–60 s', letters ? `${g.label}${String.fromCharCode(97 + i)}` : g.label)
      if (x) exercises.push(x)
    })
  }
  const warm = (d.warmup ?? []).map((s) => planned(s, week, data, '—')).filter((x): x is PlannedExercise => !!x)
  const blocks: Block[] = []
  if (warm.length) blocks.push({ kind: 'warmup', title: 'Warm-up · do first', minutes: 10, items: warm })
  if (d.cooldown) blocks.push({ kind: 'cooldown', title: d.cooldown, minutes: 10, items: [] })
  const sets = exercises.reduce((n, x) => n + x.sets, 0)
  return { weekday: d.weekday, name: d.name, parts: ['full'], exercises, blocks, minutes: Math.round(sets * 1.5) + (warm.length ? 10 : 0) + (d.cooldown ? 10 : 0) }
}

/** The week from a loaded program. */
export function customWeek(c: CustomProgram, f: FitnessSettings): Program {
  const { data } = c
  const week = Math.min(data.weeks, Math.max(1, c.week))
  const sessions = data.days.map((d) => session(d, week, data))
  const targets = weeklyTargets(f)
  const weekly = {} as Program['weekly']
  for (const { id } of MUSCLES) weekly[id] = { target: targets[id], sets: 0 }
  for (const s of sessions) {
    for (const x of s.exercises) {
      if (!isLift(x.exercise)) continue
      for (const m of x.exercise.primary) weekly[m].sets += x.sets
      for (const m of x.exercise.secondary) weekly[m].sets += x.sets / 2
    }
  }
  return {
    split: `${data.name} · week ${week} of ${data.weeks}`,
    splitWhy: '',
    sessions,
    weekly,
    trimmed: false,
    conditionNotes: [],
    limits: [],
    posture: [],
    focus: [],
    cardio: data.notes?.join(' ') ?? '',
    warnings: [],
    notes: [],
  }
}

/**
 * The loaded program if there is one, else the app's own plan. A loaded program keeps its own
 * exercises; your swaps, additions and boxing or Muay Thai days go on top.
 */
export function programFor(f: FitnessSettings, p: Profile, now = new Date()): Program {
  const c = f.customProgram
  if (!c) return buildProgram(f, p, now)
  const base = customWeek(c, f)
  const fits = (e: Exercise) => !whyNot(e, f, p)
  const swapped = (x: PlannedExercise, taken: PlannedExercise[]): PlannedExercise => {
    const to = EXERCISE_BY_ID[c.swaps?.[x.exercise.id] ?? '']
    return to && fits(to) && !taken.some((y) => y.exercise.id === to.id) ? { ...x, exercise: to, swappedFrom: x.exercise.id } : x
  }
  for (const s of base.sessions) {
    s.exercises = s.exercises.map((x) => swapped(x, s.exercises))
    for (const b of s.blocks) b.items = b.items.map((x) => swapped(x, b.items))
  }
  const trains = (m: Muscle) => base.sessions.some((s) => s.exercises.some((x) => x.exercise.primary.includes(m)))
  const upperElsewhere = trains('chest') && trains('back')
  const turns = {}
  weekLayout(f).forEach((day, weekday) => {
    const parts = day.filter((x) => x === 'boxing' || x === 'muaythai')
    if (!parts.length) return
    const s = base.sessions.find((x) => x.weekday === weekday)
    const swapFor = (e: Exercise, taken: PlannedExercise[]) => swapped({ exercise: e, sets: 1, reps: '', rir: '', rest: '' }, taken).exercise
    const blocks = strikeBlocks(f, p, { parts, weekday, lifts: s?.exercises ?? [], upperElsewhere }, turns, swapFor, now)
    if (!blocks.length) return
    const names = parts.map((x) => DAY_PART_LABEL[x])
    if (s) Object.assign(s, { name: [s.name, ...names].join(' + '), parts: [...s.parts, ...parts], blocks: [...s.blocks, ...blocks] })
    else base.sessions.push({ weekday, name: names.join(' + '), parts, exercises: [], blocks, minutes: 0 })
  })
  base.sessions.sort((a, b) => a.weekday - b.weekday)
  for (const s of base.sessions) {
    const edit = c.edits?.[String(s.weekday)]
    if (edit) applyDayEdit(s, edit, fits, (e) => addedLift(e, f, p))
    // The program's own warm-up and cool-down keep the time it gives them.
    timeSession({ ...s, blocks: s.blocks.filter((b) => b.strike || b.items.some((x) => x.added)) })
    const sets = s.exercises.reduce((n, x) => n + x.sets, 0)
    s.minutes = Math.round(sets * 1.5) + s.blocks.reduce((m, b) => m + b.minutes, 0)
  }
  return { ...base, weekly: weeklySets(base.sessions, weeklyTargets(f), true) }
}

// ---------- Where your own changes are kept ----------

/** Changes to single days: with the loaded program while there is one, otherwise with your own plan. */
export const editsOf = (f: FitnessSettings): Record<string, DayEdit> => (f.customProgram ? f.customProgram.edits : f.dayEdits) ?? {}
export const withEdits = (f: FitnessSettings, edits: Record<string, DayEdit>): Partial<FitnessSettings> =>
  f.customProgram ? { customProgram: { ...f.customProgram, edits } } : { dayEdits: edits }
export const swapsOf = (f: FitnessSettings): Record<string, string> => (f.customProgram ? f.customProgram.swaps : f.swaps) ?? {}
export const withSwaps = (f: FitnessSettings, swaps: Record<string, string>): Partial<FitnessSettings> =>
  f.customProgram ? { customProgram: { ...f.customProgram, swaps } } : { swaps }
