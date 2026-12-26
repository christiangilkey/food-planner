import type { Claim } from '../data/conditions'
import { RECIPE_BY_ID } from '../data/recipes'
import { LIMITATION_BY_ID, type Limitation } from '../data/limitations'
import { POSTURE_GOAL_BY_ID, type PostureGoal, type PostureGoalId } from '../data/mobility'
import {
  ACCESS, canDo, CONDITION_TRAINING, DAY_PART_LABEL, EXERCISE_BY_ID, EXERCISES, EXTRA_DAYS, FUEL, gearOf, isLift, isLiftDay, kindOf, MUSCLE_LABEL, MUSCLES, VTAPER,
  REGION_LABEL, type DayPart, type EquipmentId, type Exercise, type ExerciseKind, type ExtraDay, type HeadId, HEADS, type LiftDay, MUSCLE_DAYS, type Muscle, type Region, type Stress, type StrikeArt, type TrainingGoal,
} from '../data/training'
import { STRIKE_ARTS } from '../data/striking'
import type { Activity, AppState, BodyCheckIn, DayEdit, FiberStyle, FitnessSettings, Profile, StretchFocus, StrikeType, TrainingPlace } from '../types'
import { hasCondition } from './conditions'
import { computeTargets, lbToKg } from './energy'
import { servingTotals } from './nutrition'
import { DAYS } from './plan-utils'
import { formatTime, parseTime } from './schedule'
import { cardioSession, hiitSession, runOf, type IntervalSpec, type RunPart } from './running'
import { defaultType, strikeMinutes, strikeSession, strikeWeek } from './striking'
import { analyzeSleep } from './sleep'

export const DAY_MUSCLES: Record<LiftDay, Muscle[]> = {
  full: ['quads', 'back', 'chest', 'hamstrings', 'glutes', 'shoulders', 'triceps', 'biceps', 'calves', 'abs'],
  upper: ['back', 'chest', 'shoulders', 'triceps', 'biceps'],
  lower: ['quads', 'hamstrings', 'glutes', 'calves', 'abs'],
  push: ['chest', 'shoulders', 'triceps'],
  pull: ['back', 'shoulders', 'biceps', 'abs'],
  legs: ['quads', 'hamstrings', 'glutes', 'calves'],
  chest: ['chest'], back: ['back'], shoulders: ['shoulders'], biceps: ['biceps'], triceps: ['triceps'],
  quads: ['quads'], hamstrings: ['hamstrings'], glutes: ['glutes'], calves: ['calves'],
  // Obliques count with the abs in weekly sets; what differs is the exercises (see OBLIQUES).
  core: ['abs'], abs: ['abs'], obliques: ['abs'],
}

/** Muscles picked by name for a day, so they always get an exercise of their own. */
const askedFor = (parts: DayPart[]) =>
  new Set([...MUSCLE_DAYS.filter((x) => parts.includes(x.id)).map((x) => DAY_MUSCLES[x.id][0]), ...(parts.includes('core') ? (['abs'] as Muscle[]) : [])])
/** Core exercises that work mostly the sides of the waist. */
export const OBLIQUES = ['side_plank', 'pallof', 'woodchop']
/** Which part of the core a day asks for by name. */
const coreParts = (parts: DayPart[]) => ({ abs: parts.includes('core') || parts.includes('abs'), obliques: parts.includes('core') || parts.includes('obliques') })

/** Muscles a lifting day trains: everything on a full-body day, else every part's muscles, in a sensible order. */
export function dayMuscles(parts: LiftDay[]): Muscle[] {
  if (!parts.length) return []
  if (parts.includes('full')) return DAY_MUSCLES.full
  const set = new Set(parts.flatMap((p) => DAY_MUSCLES[p]))
  return DAY_MUSCLES.full.filter((m) => set.has(m))
}

/** Splits that train every muscle at least twice a week for 2–6 days. */
export const SPLITS: Record<number, { kinds: LiftDay[]; weekdays: number[]; name: string; why: string }> = {
  2: { kinds: ['full', 'full'], weekdays: [0, 3], name: 'Full body, twice a week', why: 'With two days, training everything each day is the only way to hit each muscle twice.' },
  3: { kinds: ['full', 'full', 'full'], weekdays: [0, 2, 4], name: 'Full body, three days', why: 'Every muscle three times a week, with a rest day between sessions.' },
  4: { kinds: ['upper', 'lower', 'upper', 'lower'], weekdays: [0, 1, 3, 4], name: 'Upper / lower', why: 'Each half of the body twice a week, with shorter sessions than full body.' },
  5: { kinds: ['upper', 'lower', 'push', 'pull', 'legs'], weekdays: [0, 1, 2, 3, 4], name: 'Upper / lower + push / pull / legs', why: 'Every muscle twice a week across five shorter sessions.' },
  6: { kinds: ['push', 'pull', 'legs', 'push', 'pull', 'legs'], weekdays: [0, 1, 2, 3, 4, 5], name: 'Push / pull / legs, twice', why: 'Each muscle twice a week with lots of room for extra sets.' },
}

const clampDays = (n: number) => Math.max(2, Math.min(6, Math.round(n)))

/** Fixed styles, for any number of days. */
export const FIXED: Record<'full' | 'upper_lower' | 'ppl', (n: number) => LiftDay[]> = {
  full: (n) => Array.from({ length: n }, () => 'full'),
  upper_lower: (n) => Array.from({ length: n }, (_, i) => (i % 2 ? 'lower' : 'upper')),
  ppl: (n) => Array.from({ length: n }, (_, i) => (['push', 'pull', 'legs'] as const)[i % 3]),
}

/** Where added stretch, yoga or balance sessions go, best first: the weekend, then midweek gaps. */
const FREE_ORDER = [6, 5, 2, 3, 1, 4, 0]

/** Monday to Sunday, what each day holds (an empty day is rest). */
export function weekLayout(f: FitnessSettings): DayPart[][] {
  if (f.layout === 'custom' && Array.isArray(f.week) && f.week.length === 7) return f.week.map((d) => [...d])
  const n = clampDays(f.days)
  const split = SPLITS[n]
  const kinds = f.layout === 'full' || f.layout === 'upper_lower' || f.layout === 'ppl' ? FIXED[f.layout](n) : split.kinds
  const week: DayPart[][] = Array.from({ length: 7 }, () => [])
  split.weekdays.forEach((wd, i) => week[wd].push(kinds[i]))
  for (const { id } of EXTRA_DAYS) {
    for (let k = 0; k < Math.min(7, f.extraDays?.[id] ?? 0); k++) {
      // A free day if there is one; otherwise added to the least busy day that doesn't have it yet.
      const d = FREE_ORDER.find((x) => !week[x].length) ?? FREE_ORDER.filter((x) => !week[x].includes(id)).sort((a, b) => week[a].length - week[b].length)[0]
      if (d === undefined) break
      week[d].push(id)
    }
  }
  return week
}

/** How many days a week include lifting. */
export const liftDayCount = (f: FitnessSettings) => weekLayout(f).filter((d) => d.some(isLiftDay)).length

/** A session's name inside a sentence; Muay Thai keeps its capitals. */
export const inSentence = (label: string) => (label === 'Muay Thai' ? label : label.toLowerCase())

function layoutText(f: FitnessSettings, week: DayPart[][]): { name: string; why: string } {
  const n = clampDays(f.days)
  const extras = EXTRA_DAYS.map((d) => [d, week.filter((x) => x.includes(d.id)).length] as const).filter(([, c]) => c > 0)
  const tail = extras.length ? ` + ${extras.map(([d, c]) => `${c > 1 ? `${c} ` : ''}${inSentence(d.label)}`).join(', ')}` : ''
  const base =
    f.layout === 'custom' ? { name: 'Your own week', why: 'Built day by day by you. Each lifting day gets the exercises for the muscles it covers.' }
      : f.layout === 'full' ? { name: `Full body, ${n} days`, why: 'Every muscle each session, so each one is trained as often as you lift.' }
        : f.layout === 'upper_lower' ? { name: 'Upper / lower', why: n % 2 ? 'Upper and lower days alternate; with an odd number of days, the upper body gets the extra day.' : 'Each half of the body twice a week.' }
          : f.layout === 'ppl' ? { name: 'Push / pull / legs', why: n < 6 ? 'Pushing, pulling and legs in turn; with fewer than 6 days some muscles are trained only once a week.' : 'Each muscle twice a week.' }
            : SPLITS[n]
  return { name: base.name + tail, why: base.why }
}

/** Hard sets per muscle per week. Priorities get more; the rest get enough to keep growing (Bickel 2011). */
export function weeklyTargets(f: FitnessSettings): Record<Muscle, number> {
  const table: Record<TrainingGoal, { priority: number[]; other: number[] }> = {
    hypertrophy: { priority: [12, 16, 20], other: [8, 10, 12] },
    recomp: { priority: [12, 14, 18], other: [8, 10, 10] },
    strength: { priority: [10, 14, 16], other: [8, 10, 10] },
    health: { priority: [8, 8, 10], other: [4, 6, 6] },
  }
  const level = f.experience === 'new' ? 0 : f.experience === 'some' ? 1 : 2
  const out = {} as Record<Muscle, number>
  for (const { id } of MUSCLES) {
    const pri = f.priorities.includes(id)
    let n = (pri ? table[f.goal].priority : table[f.goal].other)[level]
    // Calves and abs get indirect work from squats, hinges and bracing.
    if (!pri && (id === 'calves' || id === 'abs')) n = Math.min(n, 6)
    out[id] = n
  }
  return out
}

export interface PlannedExercise {
  exercise: Exercise
  sets: number
  reps: string
  /** Reps to leave in the tank. */
  rir: string
  rest: string
  /** Main target of this pick (lifts). */
  for?: Muscle
  /** For stretches, poses and balance drills: the whole dose, e.g. "2 × 30–60 s each side". */
  hold?: string
  /** The exercise the plan chose before your swap. */
  swappedFrom?: string
  /** You added it to this day yourself. */
  added?: boolean
  note?: string
  /** Shown instead of the exercise name, e.g. "Intervals: 4 × 4 min". */
  label?: string
  /** Interval reps for the lap/break timer. */
  interval?: IntervalSpec
  /** The part of the muscle you asked this exercise to target. */
  head?: HeadId
}

/** A stretch, yoga or balance part of a day, or a short cool-down after lifting. */
export interface Block {
  kind: ExtraDay | 'cooldown' | 'bone' | 'warmup'
  title: string
  minutes: number
  items: PlannedExercise[]
  /** Boxing and Muay Thai parts: what the session works on, and a line about how to fit it in. */
  strike?: { art: StrikeArt; type: StrikeType; note?: string }
}

/** Every lift on a day that counts toward its muscles: the lifting, plus the heavy work in boxing and Muay Thai parts. */
export const liftsOf = (s: Session): PlannedExercise[] =>
  [...s.exercises, ...s.blocks.filter((b) => b.strike).flatMap((b) => b.items)].filter((x) => isLift(x.exercise))

export interface Session {
  weekday: number
  name: string
  /** What the day holds, as chosen (or from the layout). */
  parts: DayPart[]
  /** Lifting. */
  exercises: PlannedExercise[]
  /** Stretch, yoga, balance or cool-down parts, after the lifting. */
  blocks: Block[]
  minutes: number
}

export interface Program {
  split: string
  splitWhy: string
  sessions: Session[]
  weekly: Record<Muscle, { target: number; sets: number }>
  /** Sets had to be cut to fit the session length. */
  trimmed: boolean
  conditionNotes: Claim[]
  /** Limitations that shaped this week. */
  limits: Limitation[]
  /** Posture goals that shaped this week. */
  posture: PostureGoal[]
  /** Regions the stretches focus on: yours, then your posture goals'. */
  focus: Region[]
  cardio: string
  warnings: string[]
  /** Softer notes about the week (a muscle trained only once, say). */
  notes: string[]
}

const SET_MIN = { compound: 3, isolation: 2 } // minutes per working set including rest (app convention)
const WARMUP_MIN = 8
/** Minutes per stretch, pose or balance drill, both sides (app convention). */
const ITEM_MIN: Record<ExerciseKind, number> = { strength: 3, mobility: 3, yoga: 2, balance: 3, bone: 3, cardio: 10, power: 5 }
export const DEFAULT_EXTRA_MIN = 15

const isPregnant = (p: Profile) => p.meds.pregnant
const activeConditionTraining = (p: Profile) =>
  CONDITION_TRAINING.filter((c) => (c.condition === 'pregnant' ? isPregnant(p) : c.condition === 'diabetesMeds' ? p.meds.diabetesMeds : hasCondition(p, c.condition)))

function prescription(e: Exercise, f: FitnessSettings, minRir: number, firstCompound: boolean, fiber?: { style?: FiberStyle; careful: boolean }): Pick<PlannedExercise, 'reps' | 'rir' | 'rest'> {
  const fresh = f.experience === 'new'
  // Moving your own body weight (on the floor or in suspension straps): progress with reps and harder versions.
  const loadless = e.gear.every((g) => g === 'bodyweight' || g === 'suspension')
  if (e.isometric) return { reps: HOLDS[e.id] ?? '30–60 s hold', rir: '—', rest: '1–2 min' }
  if (fiber?.style === 'fast') {
    const rir = Math.max(minRir, fiber.careful ? 2 : 1)
    const reps = loadless ? '6–10' : fiber.careful ? (e.compound ? '6–8' : '8–10') : e.compound ? '4–6' : '6–8'
    return { reps, rir: `${rir}–${rir + 1}`, rest: e.compound ? '3–5 min' : '2–3 min' }
  }
  if (fiber?.style === 'slow') {
    const rir = Math.max(minRir, fiber.careful ? 1 : 0)
    return { reps: e.compound && !loadless ? '15–20' : '20–30', rir: `${rir}–${rir + 1}`, rest: '1–2 min' }
  }
  if (e.compound) {
    if (f.goal === 'strength' && firstCompound && !loadless) return { reps: '3–6', rir: '2–3', rest: '3–5 min' }
    const rir = Math.max(minRir, fresh || f.goal === 'health' ? 2 : 1)
    return { reps: loadless ? '8–20' : f.goal === 'health' ? '8–12' : '6–10', rir: `${rir}–${rir + 1}`, rest: '2–3 min' }
  }
  const rir = fresh || f.goal === 'health' ? '1–2' : '0–2'
  return { reps: loadless ? '12–25' : f.goal === 'health' ? '12–15' : '10–15', rir, rest: '1–2 min' }
}

const HOLDS: Record<string, string> = { plank: '30–60 s hold', side_plank: '20–45 s each side', farmer_carry: '30–45 s walk', wall_sit: '2 min hold' }

/** A stretch, pose or balance drill as a plan line. */
const holdLine = (e: Exercise, extra: Partial<PlannedExercise> = {}): PlannedExercise =>
  ({ exercise: e, sets: 1, reps: e.hold ?? '', hold: e.hold ?? '', rir: '—', rest: '—', ...extra })

// ── Where you train, what you have, and what your body needs ─────────────

/** Your places; without any saved, one place built from the old "where you train" choice. */
export function placesOf(f: FitnessSettings): TrainingPlace[] {
  if (f.places?.length) return f.places
  const a = ACCESS.find((x) => x.id === f.access) ?? ACCESS[0]
  return [{ id: 'main', name: a.id === 'gym' ? 'Gym' : a.id === 'home' ? 'Home' : 'Anywhere', equipment: [...a.equipment] }]
}
export const activePlace = (f: FitnessSettings): TrainingPlace => placesOf(f).find((x) => x.id === f.place) ?? placesOf(f)[0]
export const equipmentOf = (f: FitnessSettings): EquipmentId[] => activePlace(f).equipment

/**
 * Limitations in force: the ones ticked on the Train tab, plus osteoporosis when it's a health
 * condition in the profile (so the diet and the training always agree).
 */
export function limitationsOf(f: FitnessSettings, p?: Profile): Limitation[] {
  const ids = new Set(f.limitations ?? [])
  if (p && hasCondition(p, 'osteoporosis')) ids.add('osteoporosis')
  return [...ids].map((id) => LIMITATION_BY_ID[id]).filter(Boolean)
}

/** Joint stresses to avoid: from limitations, plus lying face down in pregnancy. */
function avoidedStress(f: FitnessSettings, p: Profile): Set<Stress> {
  const out = new Set<Stress>(limitationsOf(f, p).flatMap((l) => l.avoid))
  if (p.meds.pregnant) out.add('prone')
  return out
}

/** The stresses that count: a balance drill done holding a counter doesn't count as unsupported balance. */
const stressOf = (e: Exercise): Stress[] => (e.stress ?? []).filter((s) => !(s === 'balance' && e.support))

/** Why an exercise can't be planned right now, or null if it can. */
export function whyNot(e: Exercise, f: FitnessSettings, p: Profile): string | null {
  if (!canDo(e, gearOf(equipmentOf(f)))) return `Needs equipment you haven’t ticked for ${activePlace(f).name}`
  const avoid = avoidedStress(f, p)
  const hit = limitationsOf(f, p).find((l) => stressOf(e).some((s) => l.avoid.includes(s)))
  if (hit) return `Not with ${hit.label.toLowerCase()}`
  if (stressOf(e).some((s) => avoid.has(s)) || (p.meds.pregnant && e.supine)) return 'Not in pregnancy'
  if (f.avoid?.includes(e.id)) return 'You chose not to do this one'
  return null
}

/** Exercises the planner may use right now (lifts for volume, plus stretches, poses and balance drills). */
export function usableExercises(f: FitnessSettings, p: Profile): Exercise[] {
  return EXERCISES.filter((e) => !e.addOnOnly && !whyNot(e, f, p))
}

const regionOverlap = (a: Exercise, b: Exercise) => (a.regions ?? []).filter((r) => b.regions?.includes(r)).length

/**
 * Other exercises that do the same job and fit your equipment and body, best match first: lifts for
 * the same main muscle, stretches and poses for the same regions, or other balance drills.
 */
export function alternativesFor(e: Exercise, f: FitnessSettings, p: Profile): Exercise[] {
  const pool = usableExercises(f, p).filter((x) => x.id !== e.id)
  const k = kindOf(e)
  if (k === 'strength') {
    return pool
      .filter((x) => isLift(x) && x.primary[0] === e.primary[0])
      .sort((a, b) => Number(b.compound === e.compound) - Number(a.compound === e.compound) || a.name.localeCompare(b.name))
  }
  if (k === 'balance') {
    return pool.filter((x) => kindOf(x) === 'balance' || (!isLift(x) && x.stress?.includes('balance')))
  }
  if (k === 'cardio') return pool.filter((x) => kindOf(x) === 'cardio')
  if (k === 'power') return pool.filter((x) => x.family === e.family)
  return pool
    .filter((x) => (kindOf(x) === 'mobility' || kindOf(x) === 'yoga') && regionOverlap(x, e) > 0)
    .sort((a, b) => regionOverlap(b, e) - regionOverlap(a, e) || Number(kindOf(b) === k) - Number(kindOf(a) === k) || a.name.localeCompare(b.name))
}

/** Everything you could add to a day, by kind, leaving out what's already on it. */
export function addableFor(s: Session, f: FitnessSettings, p: Profile): Record<ExerciseKind, Exercise[]> {
  const on = new Set([...s.exercises, ...s.blocks.flatMap((b) => b.items)].map((x) => x.exercise.id))
  const out: Record<ExerciseKind, Exercise[]> = { strength: [], mobility: [], yoga: [], balance: [], bone: [], cardio: [], power: [] }
  // Including the ones the planner only uses for a reason (rotator cuff work, wall sits): you're asking for it.
  for (const e of EXERCISES) if (!on.has(e.id) && !whyNot(e, f, p)) out[kindOf(e)].push(e)
  out.strength.sort((a, b) => MUSCLES.findIndex((m) => m.id === a.primary[0]) - MUSCLES.findIndex((m) => m.id === b.primary[0]) || a.name.localeCompare(b.name))
  return out
}

/** Lifting time for a session. Blood-pressure wall sits are extra (they can be done at home, any time). */
const minutesOf = (list: PlannedExercise[]) => {
  const lifts = list.filter((x) => isLift(x.exercise) && x.exercise.id !== 'wall_sit')
  if (!lifts.length) return list.length * 3
  return WARMUP_MIN + lifts.reduce((m, x) => m + x.sets * (x.exercise.compound ? SET_MIN.compound : SET_MIN.isolation), 0) + (list.length - lifts.length - list.filter((x) => x.exercise.id === 'wall_sit').length) * 3
}
const blockMinutes = (items: PlannedExercise[]) => items.reduce((m, x) => m + ITEM_MIN[kindOf(x.exercise)], 0)
const strikeBlockMinutes = (items: PlannedExercise[]) => Math.round(items.reduce((m, x) => m + strikeMinutes(x), 0))
/** 4 × 2-minute holds with 2 minutes between. */
export const WALL_SIT_MIN = 16

/** What each lifting muscle stretches best afterwards, for cool-downs. */
const MUSCLE_REGIONS: Record<Muscle, Region[]> = {
  chest: ['chest'], back: ['lats', 'upper_back'], shoulders: ['shoulders'], biceps: ['chest'], triceps: ['lats'],
  quads: ['quads', 'hip_flexors'], hamstrings: ['hamstrings'], glutes: ['glutes'], calves: ['calves'], abs: ['lower_back'],
}
/** Osteoporosis or a spine fracture, from the Train tab or the health profile. */
const boneCondition = (f: FitnessSettings, p: Profile) => limitationsOf(f, p).some((l) => l.id === 'osteoporosis' || l.id === 'spine_fracture')
/** Bone-loading work is planned: chosen as an extra, or automatic with a bone condition. */
export const boneOn = (f: FitnessSettings, p: Profile) => !!f.addOns?.includes('bone') || boneCondition(f, p)

/**
 * How this exercise is done differently for you: one line per limitation that changes it, plus
 * breathing for high blood pressure and warning signs in pregnancy.
 */
export function adaptationsFor(e: Exercise, f: FitnessSettings, p: Profile): string[] {
  const out = limitationsOf(f, p).flatMap((l) => (l.cues ?? []).filter((c) => c.when(e)).map((c) => c.text))
  const lift = isLift(e)
  if (lift && hasCondition(p, 'hypertension') && !out.some((t) => /hold your breath/.test(t))) out.push('For your blood pressure: breathe out on the effort, never hold your breath, and keep a couple of reps in reserve.')
  if (p.meds.pregnant && (lift || kindOf(e) === 'bone' || kindOf(e) === 'power')) out.push('In pregnancy: stop and get advice if you feel dizzy, short of breath before starting, chest pain, or any bleeding or fluid loss.')
  return unique(out)
}

/** Regions a general stretch session covers when you haven't picked any. */
const DEFAULT_REGIONS: Region[] = ['hip_flexors', 'hamstrings', 'chest', 'upper_back', 'glutes', 'calves', 'lats', 'quads', 'adductors', 'lower_back']

/** The stretches for each side of the shoulder, so picking Shoulders covers all of it. */
const SHOULDER_PARTS = [['clasped_hands_stretch', 'bridge_pose'], ['side_shoulder_stretch'], ['cross_body_stretch', 'thread_needle']]

const unique = <T,>(xs: T[]) => [...new Set(xs)]

/** A short name for a posture goal in a session title: the label without its aside. */
const goalShort = (id: PostureGoalId) => (POSTURE_GOAL_BY_ID[id]?.label ?? id).replace(/\s*\(.*\)\s*$/, '')

/**
 * One day's stretch focus turned into a region order and a title.
 * Stiff areas first, with a second hold each when there is room; then posture goals; then what you trained.
 * `trained` is the day's lifted muscles, or the day before's on a day without lifting.
 */
export function stretchFocusPlan(focus: StretchFocus | undefined, trained: Muscle[], n: number): { regions: Region[]; title: string } {
  const areas = unique(focus?.regions ?? [])
  const goals = unique(focus?.goals ?? []).filter((id) => POSTURE_GOAL_BY_ID[id])
  const workout = !!focus?.workout && trained.length > 0
  // Shoulders get up to three: front, side and back. One place is kept for a posture goal.
  const room = n - (areas.length - 1) - (goals.length ? 1 : 0)
  const shoulders = areas.includes('shoulders') ? Math.max(1, Math.min(3, room)) : 0
  const others = areas.length - (shoulders ? 1 : 0)
  const each = others * 2 + shoulders <= n ? 2 : 1
  const regions: Region[] = [
    ...areas.flatMap((r) => Array<Region>(r === 'shoulders' ? shoulders : each).fill(r)),
    ...goals.flatMap((id) => POSTURE_GOAL_BY_ID[id].stretch).filter((r) => !areas.includes(r)),
  ]
  if (workout) regions.push(...trained.flatMap((m) => MUSCLE_REGIONS[m]).filter((r) => !regions.includes(r)))
  const names = [...areas.map((r) => REGION_LABEL[r]), ...goals.map(goalShort)]
  const title = names.length
    ? `Stretch · ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`
    : workout ? 'Stretch · after your workout' : 'Stretch'
  return { regions, title }
}

/** Fewest reps to leave in the tank, from health conditions and limitations. */
export const minRirOf = (f: FitnessSettings, p: Profile) =>
  Math.max(0, ...activeConditionTraining(p).map((r) => r.minRir ?? 0), ...limitationsOf(f, p).map((l) => l.minRir ?? 0))

/** Why boxing and Muay Thai stay easy for this person, or nothing when hard work is fine. */
export function strikeCaution(f: FitnessSettings, p: Profile): string | undefined {
  if (p.meds.pregnant) return 'In pregnancy, stick to easy shadowboxing: no bag work, jumps or hard twists.'
  const hit = limitationsOf(f, p).find((l) => ['heart', 'spine_fracture', 'eye', 'hernia'].includes(l.id))
  return hit && `With ${hit.id === 'heart' ? 'a heart condition' : hit.id === 'spine_fracture' ? 'a past spine fracture' : hit.id === 'eye' ? 'glaucoma or recent eye surgery' : 'a hernia or recent surgery'}, stick to easy shadowboxing until your doctor says all-out work is fine.`
}

/**
 * A day's boxing and Muay Thai parts. `turns` counts each art across the week, so sessions alternate;
 * `lifts` is what the day already trains, which stands in for the heavy part.
 */
export function strikeBlocks(f: FitnessSettings, p: Profile, day: { parts: DayPart[]; weekday: number; lifts: PlannedExercise[]; upperElsewhere: boolean },
  turns: Partial<Record<StrikeArt, number>>, swap: (e: Exercise, taken: PlannedExercise[]) => Exercise, now: Date): Block[] {
  const blocks: Block[] = []
  const noSupine = activeConditionTraining(p).some((r) => r.noSupine)
  for (const art of STRIKE_ARTS.filter((a) => day.parts.includes(a))) {
    const turn = (turns[art] = (turns[art] ?? -1) + 1)
    const type = f.strikeType?.[String(day.weekday)]?.[art] ?? defaultType(turn)
    const s = strikeSession({
      art, type, turn, swap,
      week: strikeWeek(f.striking?.start, now).week,
      ok: (e) => !whyNot(e, f, p) && !(noSupine && e.supine),
      beginner: f.experience === 'new',
      minRir: minRirOf(f, p),
      gentle: strikeCaution(f, p),
      noStrain: hasCondition(p, 'hypertension'),
      taken: [...day.lifts, ...blocks.flatMap((b) => b.items)],
      second: blocks.length > 0,
      upperElsewhere: day.upperElsewhere,
    })
    if (s.items.length) blocks.push({ kind: art, title: s.title, minutes: strikeBlockMinutes(s.items), items: s.items, strike: { art, type, ...(s.note ? { note: s.note } : {}) } })
  }
  return blocks
}

/** Your own changes to a day: exercises taken out, then added. */
export function applyDayEdit(s: Session, edit: DayEdit, fits: (e: Exercise) => boolean, asLift: (e: Exercise) => PlannedExercise) {
  const gone = new Set(edit.remove ?? [])
  const keep = (x: PlannedExercise) => !gone.has(x.exercise.id) && !(x.swappedFrom && gone.has(x.swappedFrom))
  // A part that had nothing in it to begin with (a written cool-down, say) stays.
  const bare = new Set(s.blocks.filter((b) => !b.items.length))
  s.exercises = s.exercises.filter(keep)
  for (const b of s.blocks) b.items = b.items.filter(keep)
  for (const id of edit.add ?? []) {
    const e = EXERCISE_BY_ID[id]
    if (!e || gone.has(id) || !fits(e)) continue
    if ([...s.exercises, ...s.blocks.flatMap((b) => b.items)].some((x) => x.exercise.id === id)) continue
    if (isLift(e)) {
      s.exercises.push(asLift(e))
      continue
    }
    const k = kindOf(e)
    const kind: Block['kind'] = k === 'yoga' || k === 'balance' || k === 'bone' || k === 'cardio' ? k : k === 'power' ? (e.family === 'kick' ? 'muaythai' : 'boxing') : 'stretch'
    const block = s.blocks.find((b) => b.kind === kind) ?? (k === 'power' ? s.blocks.find((b) => b.strike) : s.blocks.find((b) => b.kind === 'cooldown' && b.items.length))
      ?? (s.blocks[s.blocks.push({ kind, title: 'Added by you', minutes: 0, items: [] }) - 1])
    block.items.push(holdLine(e, { added: true }))
  }
  s.blocks = s.blocks.filter((b) => b.items.length || bare.has(b))
}
/** An exercise you added yourself, with sets and reps for your goal. */
export const addedLift = (e: Exercise, f: FitnessSettings, p: Profile): PlannedExercise =>
  ({ exercise: e, sets: e.compound ? 3 : 2, for: e.primary[0], added: true, ...prescription(e, f, e.compound ? minRirOf(f, p) : 0, false) })
/** Minutes for a day and its parts, once its exercises are settled. */
export function timeSession(s: Session) {
  for (const b of s.blocks) {
    if (b.strike || b.kind === 'boxing' || b.kind === 'muaythai') b.minutes = strikeBlockMinutes(b.items)
    else if (b.kind !== 'cardio' && b.kind !== 'hiit') b.minutes = blockMinutes(b.items)
  }
}
/** Hard sets per muscle across the week. Add-on work doesn't count, unless `all` says so (a loaded program, where every lift is on purpose). */
export function weeklySets(sessions: Session[], targets: Record<Muscle, number>, all = false): Program['weekly'] {
  const weekly = {} as Program['weekly']
  for (const { id } of MUSCLES) weekly[id] = { target: targets[id], sets: 0 }
  for (const s of sessions) for (const x of liftsOf(s)) {
    if (x.exercise.addOnOnly && !all) continue
    for (const q of x.exercise.primary) weekly[q].sets += x.sets
    for (const q of x.exercise.secondary) weekly[q].sets += x.sets / 2
  }
  return weekly
}

/** Build the week: layout, exercises, sets, reps, effort and rest, stretches, poses, balance and striking work. */
export function buildProgram(f: FitnessSettings, p: Profile, now = new Date()): Program {
  const week = weekLayout(f)
  const layout = layoutText(f, week)
  const rules = activeConditionTraining(p)
  const limits = limitationsOf(f, p)
  const minRir = minRirOf(f, p)
  const noSupine = rules.some((r) => r.noSupine)
  const targets = weeklyTargets(f)
  const usableAll = usableExercises(f, p).filter((e) => !(noSupine && e.supine))
  const usable = usableAll.filter(isLift)
  const usableIds = new Set(usableAll.map((e) => e.id))
  const gear = gearOf(equipmentOf(f))
  const prefer = f.preset === 'vtaper' ? VTAPER.prefer : {}
  const fits = (e: Exercise | undefined): e is Exercise => !!e && !whyNot(e, f, p) && !(noSupine && e.supine)
  const extraMin = Math.max(5, f.extraMin ?? DEFAULT_EXTRA_MIN)

  const posture = (f.postureGoals ?? []).map((id) => POSTURE_GOAL_BY_ID[id]).filter(Boolean)
  const focus = unique<Region>([...(f.stretchRegions ?? []), ...posture.flatMap((g) => g.stretch)])
  const hasStretchDay = week.some((d) => d.includes('stretch') || d.includes('yoga'))

  const liftParts = week.map((d) => d.filter(isLiftDay))
  const hits = {} as Record<Muscle, number>
  for (const { id } of MUSCLES) hits[id] = liftParts.filter((d) => dayMuscles(d).includes(id)).length
  const seen = {} as Record<Muscle, number>
  const blockSeen: Record<string, number> = {}
  const strikeTurns: Partial<Record<StrikeArt, number>> = {}

  // Your swap wins when it still fits your equipment and body and isn't already in the list.
  const swapped = (picked: Exercise, taken: PlannedExercise[]) => {
    const mine = f.swaps?.[picked.id]
    return mine && usableIds.has(mine) && !taken.some((x) => x.exercise.id === mine) ? EXERCISE_BY_ID[mine] : picked
  }

  /** Stretches (or poses) for regions, focus first; rotates through the rest across the week. */
  const stretchPick = (regions: Region[], n: number, occ: number, kinds: ExerciseKind[], taken: PlannedExercise[]): PlannedExercise[] => {
    const out: PlannedExercise[] = []
    const pool = usableAll.filter((e) => kinds.includes(kindOf(e)))
    for (const r of regions) {
      if (out.length >= n) break
      const options = pool.filter((e) => e.regions?.includes(r) && ![...out, ...taken].some((x) => x.exercise.id === e.id || x.swappedFrom === e.id))
      const missing = r === 'shoulders'
        ? SHOULDER_PARTS.filter((ids) => !out.some((x) => ids.includes(x.exercise.id) || ids.includes(x.swappedFrom ?? ''))).flat() : []
      const best = options.filter((e) => missing.includes(e.id))
      const from = best.length ? best : options
      const picked = from[occ % Math.max(1, from.length)]
      if (!picked) continue
      const e = swapped(picked, [...out, ...taken])
      out.push(holdLine(e, e !== picked ? { swappedFrom: picked.id } : {}))
    }
    return out
  }
  const regionOrder = (occ: number, n: number, extra: Region[] = []) => {
    const rest = unique([...extra, ...DEFAULT_REGIONS]).filter((r) => !focus.includes(r))
    // Your regions every time when they fit; otherwise they take turns, like the rest.
    const mine = focus.length <= n ? focus : [...focus.slice((occ * n) % focus.length), ...focus.slice(0, (occ * n) % focus.length)]
    const shift = rest.length ? (occ * Math.max(1, n - focus.length)) % rest.length : 0
    return [...mine, ...rest.slice(shift), ...rest.slice(0, shift)]
  }

  const extraBlock = (kind: Exclude<ExtraDay, StrikeArt>, dayMusclesList: Muscle[], taken: PlannedExercise[], weekday: number): Block => {
    const occ = (blockSeen[kind] = (blockSeen[kind] ?? 0) + 1) - 1
    if (kind === 'stretch') {
      const n = Math.max(2, Math.floor(extraMin / ITEM_MIN.mobility))
      const day = stretchFocusPlan(f.stretchFocus?.[String(weekday)], dayMusclesList.length ? dayMusclesList : dayMuscles(liftParts[(weekday + 6) % 7]), n)
      const order = [...day.regions, ...regionOrder(occ, n, dayMusclesList.flatMap((m) => MUSCLE_REGIONS[m])).filter((r) => !day.regions.includes(r))]
      const items = stretchPick(order, n, occ, ['mobility', 'yoga'], taken)
      return { kind, title: day.title, minutes: blockMinutes(items), items }
    }
    if (kind === 'yoga') {
      const n = Math.max(3, Math.floor(extraMin / ITEM_MIN.yoga))
      const plan = stretchFocusPlan(f.stretchFocus?.[String(weekday)], dayMusclesList.length ? dayMusclesList : dayMuscles(liftParts[(weekday + 6) % 7]), n)
      const poses = usableAll.filter((e) => kindOf(e) === 'yoga')
      const order = (e: Exercise) => poses.indexOf(e)
      // One balance pose, then poses for your regions, then the rest taking turns across the week.
      const balancePose = poses.filter((e) => e.stress?.includes('balance'))[occ % Math.max(1, poses.filter((e) => e.stress?.includes('balance')).length)]
      const hits = (rs: Region[]) => poses.filter((e) => e.regions?.some((r) => rs.includes(r)) && e !== balancePose)
      const forFocus = unique([...hits(plan.regions), ...hits(focus)])
      const others = poses.filter((e) => e !== balancePose && !forFocus.includes(e))
      const rotated = [...others.slice(occ % Math.max(1, others.length)), ...others.slice(0, occ % Math.max(1, others.length))]
      const chosen = unique([...(balancePose ? [balancePose] : []), ...forFocus, ...rotated]).slice(0, n).sort((a, b) => order(a) - order(b))
      const items: PlannedExercise[] = []
      for (const picked of chosen) {
        const e = swapped(picked, [...items, ...taken])
        items.push(holdLine(e, e !== picked ? { swappedFrom: picked.id } : {}))
      }
      return { kind, title: plan.title.replace('Stretch', 'Yoga'), minutes: blockMinutes(items), items }
    }
    if (kind === 'cardio' || kind === 'hiit') {
      const moves = usableAll.filter((e) => kindOf(e) === 'cardio')
      const heart = limits.some((l) => l.id === 'heart')
      const steadyIds = ['brisk_walk', 'stair_climb', 'jog']
      const pickFirst = (ids: string[]) => ids.map((id) => moves.find((e) => e.id === id)).find(Boolean) ?? moves[0]
      if (!moves.length) return { kind, title: kind === 'hiit' ? 'HIIT' : 'Cardio', minutes: 0, items: [] }
      if (kind === 'hiit' && heart) {
        const total = Math.max(20, extraMin)
        const main = pickFirst(steadyIds)
        const items = [holdLine(main, {
          hold: `${total}–${total + 10} min`, reps: `${total}–${total + 10} min`,
          note: 'With a heart condition, keep to a steady pace you can talk at; ask your doctor before doing hard intervals.',
        })]
        return { kind, title: 'Cardio (steady)', minutes: total, items }
      }
      // Sessions tailored to your running level, current 5K and goal (see lib/running.ts).
      const run = runOf(f.run, f.experience, f.weightUnit)
      const jog = moves.find((e) => e.id === 'jog')
      const canRun = !!jog
      const type = kind === 'cardio' ? f.cardioType?.[String(weekday)] : undefined
      const fixed = type && { walk: 'brisk_walk', stairs: 'stair_climb', bike: 'steady_bike', row: 'steady_row', easy: '', long: '', tempo: '' }[type]
      const session = kind === 'hiit'
        ? hiitSession(run, occ, { canRun })
        : cardioSession(run, occ, { canRun, easyOnly: heart }, extraMin, type)
      const exerciseFor = (move: RunPart['move']): Exercise =>
        fixed ? EXERCISE_BY_ID[fixed] : move === 'walk' ? pickFirst(['brisk_walk', 'march_in_place'])
          : jog ?? (move === 'hard' ? pickFirst(['stair_climb', 'high_knees', 'march_in_place']) : pickFirst(['stair_climb', 'brisk_walk', 'march_in_place']))
      const items = session.parts.map((part) => holdLine(exerciseFor(part.move), {
        label: part.label, hold: part.dose, reps: part.dose, sets: 1,
        ...(part.note ? { note: part.note } : {}),
        ...(part.interval ? { interval: part.interval } : {}),
      }))
      return { kind, title: session.title, minutes: session.minutes, items }
    }
    const n = Math.max(3, Math.floor(extraMin / ITEM_MIN.balance))
    const drills = usableAll.filter((e) => kindOf(e) === 'balance')
    // New lifters and anyone with balance problems start with the easiest drills; others rotate.
    const easy = f.experience === 'new' || limits.some((l) => l.id === 'balance')
    const start = easy ? 0 : occ % Math.max(1, drills.length)
    const chosen = easy ? drills.slice(0, n) : [...drills.slice(start), ...drills.slice(0, start)].slice(0, n)
    const items: PlannedExercise[] = []
    for (const picked of chosen) {
      const e = swapped(picked, [...items, ...taken])
      items.push(holdLine(e, e !== picked ? { swappedFrom: picked.id } : {}))
    }
    const steady = limits.some((l) => l.id === 'balance')
    if (steady) for (const x of items) x.note = 'Stand next to a counter or sturdy chair and hold it whenever you need to.'
    return { kind, title: 'Balance', minutes: blockMinutes(items), items }
  }

  /** Which of its days each thinly spread muscle is on. */
  const visit = {} as Record<Muscle, number>
  const fiberFor = (weekday: number, m: Muscle) => {
    const day = f.liftFocus?.[String(weekday)]
    return { style: day?.muscles?.[m]?.fiber ?? day?.fiber, careful: f.experience === 'new' || minRir > 0 || limits.length > 0 }
  }
  const sessions: Session[] = []
  week.forEach((parts, weekday) => {
    if (!parts.length) return
    const lifts = parts.filter(isLiftDay)
    const extras = parts.filter((x): x is ExtraDay => !isLiftDay(x))
    const muscles = dayMuscles(lifts)
    const asked = askedFor(lifts)
    const list: PlannedExercise[] = []
    const credit = {} as Record<Muscle, number>
    const fine = f.liftFocus?.[String(weekday)]
    const add = (picked: Exercise, sets: number, m: Muscle, head?: HeadId) => {
      const e = swapped(picked, list)
      const firstCompound = e.compound && !list.some((x) => x.exercise.compound)
      list.push({ exercise: e, sets, for: m, ...(e !== picked ? { swappedFrom: picked.id } : {}), ...(head && HEADS[e.id]?.prime.includes(head) ? { head } : {}),
        ...prescription(e, f, e.compound ? minRir : 0, firstCompound, fiberFor(weekday, m)) })
      for (const q of e.primary) credit[q] = (credit[q] ?? 0) + sets
      for (const q of e.secondary) credit[q] = (credit[q] ?? 0) + sets / 2
    }
    // Priorities first, so they get the session's freshest effort; abs and calves always last,
    // so a tired core or calves never comes before squats and deadlifts.
    const rank = (m: Muscle) => (m === 'abs' || m === 'calves' ? 2 : f.priorities.includes(m) ? 0 : 1)
    const order = [...muscles].sort((a, b) => rank(a) - rank(b))
    for (const m of order) {
      const days = Math.max(1, hits[m])
      let want = targets[m] / days
      const heads = (fine?.muscles?.[m]?.heads ?? []).filter((h) => usable.some((e) => HEADS[e.id]?.prime.includes(h)))
      const picked = asked.has(m) || heads.length > 0
      if (picked) {
        want = Math.max(want, 2)
      } else if (want < 1.5) {
        // Too few weekly sets for every one of its days: give it 2 or so on fewer, evenly spaced
        // days, staggered between muscles so no session ends up empty.
        const visits = Math.max(1, Math.min(days, Math.round(targets[m] / 2)))
        const turn = (visit[m] = (visit[m] ?? muscles.indexOf(m) - 1) + 1)
        if (Math.floor(((turn + 1) * visits) / days) === Math.floor((turn * visits) / days)) continue
        want = targets[m] / visits
      }
      let remaining = want - (credit[m] ?? 0)
      const big = ['quads', 'back', 'chest', 'hamstrings', 'glutes'].includes(m)
      // Big muscles always get one direct exercise on their days; helper credit alone isn't enough.
      const direct = list.some((x) => x.exercise.primary.includes(m))
      if (remaining < 1.5 && !heads.length && !((big || picked) && !direct && want >= 2)) continue
      remaining = Math.max(remaining, 2)
      const occurrence = (seen[m] = (seen[m] ?? 0) + 1) - 1
      if (heads.length) {
        // One exercise for each part picked, up to three a day; with more, they take turns.
        const from = (occurrence * 3) % heads.length
        const now = heads.length <= 3 ? heads : [...heads.slice(from), ...heads.slice(0, from)].slice(0, 3)
        const each = Math.max(2, Math.min(4, Math.round(remaining / now.length)))
        for (const h of now) {
          if (list.some((x) => x.head && HEADS[x.exercise.id]?.prime[0] === h)) continue
          const rank = (e: Exercise) => HEADS[e.id].prime.indexOf(h) + (e.primary[0] === m ? 0 : 10)
          const options = usable.filter((e) => HEADS[e.id]?.prime.includes(h) && !list.some((x) => x.exercise.id === e.id))
          const best = Math.min(...options.map(rank))
          const top = options.filter((e) => rank(e) === best)
          if (top.length) add(top[occurrence % top.length], each, m, h)
        }
        continue
      }
      const all = usable.filter((e) => e.primary[0] === m && !list.some((x) => x.exercise.id === e.id))
      const core = m === 'abs' ? coreParts(lifts) : { abs: false, obliques: false }
      const sides = all.filter((e) => OBLIQUES.includes(e.id))
      const front = all.filter((e) => !OBLIQUES.includes(e.id))
      // Abs, obliques or both, as picked; both means one exercise for each.
      const part = core.abs ? front : core.obliques ? sides : all
      const pool = part.length ? part : all
      const compounds = pool.filter((e) => e.compound)
      const isolations = pool.filter((e) => !e.compound)
      // A preset's favorite exercises come first, rotating across the week.
      const liked = (prefer[m] ?? []).map((id) => pool.find((e) => e.id === id)).filter((e): e is Exercise => !!e)
      const first = liked[occurrence % Math.max(1, liked.length)]
        ?? (big ? compounds : isolations)[occurrence % Math.max(1, (big ? compounds : isolations).length)] ?? pool[occurrence % Math.max(1, pool.length)]
      if (!first) continue
      // Per-day ceiling of 4 sets per pick; a muscle trained once a week still gets at most two picks.
      const s1 = Math.max(2, Math.min(4, Math.round(remaining > 4.5 ? remaining / 2 : remaining)))
      add(first, s1, m)
      remaining -= s1
      if (core.abs && core.obliques && sides.length && front.length) {
        add(sides[occurrence % sides.length], Math.max(2, Math.min(4, Math.round(remaining))), m)
      } else if (remaining >= 1.5) {
        // A different movement for the second pick: an isolation if there is one (Fonseca 2014).
        const likedOther = liked.filter((e) => e.id !== first.id)
        const others = isolations.filter((e) => e.id !== first.id)
        const rest = likedOther.length ? likedOther : others.length ? others : compounds.filter((e) => e.id !== first.id)
        const second = rest[occurrence % Math.max(1, rest.length)]
        if (second) add(second, Math.max(2, Math.min(4, Math.round(remaining))), m)
      }
    }
    const blocks: Block[] = []
    for (const kind of extras) if (kind !== 'boxing' && kind !== 'muaythai') blocks.push(extraBlock(kind, muscles, blocks.flatMap((b) => b.items), weekday))
    blocks.push(...strikeBlocks(f, p, { parts, weekday, lifts: list, upperElsewhere: hits.chest > 0 && hits.back > 0 }, strikeTurns, swapped, now))
    // Regions or posture goals but no stretch or yoga day: a short cool-down after lifting.
    if (lifts.length && focus.length && !hasStretchDay) {
      const occ = (blockSeen.cooldown = (blockSeen.cooldown ?? 0) + 1) - 1
      const items = stretchPick(regionOrder(occ, 2), 2, occ, ['mobility'], blocks.flatMap((b) => b.items))
      if (items.length) blocks.push({ kind: 'cooldown', title: 'Cool-down stretches', minutes: blockMinutes(items), items })
    }
    const liftNames = (lifts.includes('full') ? (['full'] as DayPart[]) : lifts).map((x) => DAY_PART_LABEL[x])
    const name = [...(liftNames.length > 4 ? [...liftNames.slice(0, 3), `${liftNames.length - 3} more`] : liftNames), ...extras.map((x) => DAY_PART_LABEL[x])].join(' + ')
    sessions.push({ weekday, name, parts, exercises: list, blocks, minutes: 0 })
  })

  const liftSessions = sessions.filter((s) => s.parts.some(isLiftDay))
  const firstTwo = (liftSessions.length ? liftSessions : sessions).slice(0, 2)

  // Blood pressure: isometric wall sits (4 × 2 min) on up to three lifting days.
  if (rules.some((r) => r.adds === 'isometric')) {
    for (const s of (liftSessions.length ? liftSessions : sessions).slice(0, 3)) s.exercises.push({ exercise: EXERCISE_BY_ID.wall_sit, sets: 4, reps: '2 min hold', rir: '—', rest: '2 min', for: 'quads', note: `For blood pressure, about ${WALL_SIT_MIN} minutes on top of the session (or at home on another day): hold at an effort you could just keep up for 2 minutes. Breathe throughout.` })
  }

  // Tendon add-on: Nordic hamstring curls once a week, on the first day that trains hamstrings.
  if (f.addOns?.includes('tendon') && !whyNot(EXERCISE_BY_ID.nordic, f, p)) {
    const day = sessions.find((s) => dayMuscles(s.parts.filter(isLiftDay)).includes('hamstrings'))
    day?.exercises.push({ exercise: EXERCISE_BY_ID.nordic, sets: 2, reps: '4–6 slow', rir: '1–3', rest: '2 min', for: 'hamstrings', note: 'For injury-proofing: lower as slowly as you can. Expect sore hamstrings for the first two weeks.' })
  }

  // Limitation add-ons (rotator cuff work for shoulders, back extensions for bones) on the first two days.
  for (const l of limits) for (const a of l.adds ?? []) {
    // A band exercise falls back to the cable version, and the other way round.
    const options = [a.exercise, a.exercise.replace(/^band_/, 'cable_'), a.exercise.replace(/^cable_/, 'band_')]
    const e = options.map((id) => EXERCISE_BY_ID[id]).find((x) => x && canDo(x, gear) && !whyNot(x, f, p))
    if (!e) continue
    for (const s of firstTwo) {
      if (s.exercises.some((x) => x.exercise.id === e.id)) continue
      s.exercises.push({ exercise: e, sets: a.sets, reps: a.reps, rir: '2–3', rest: '1 min', for: e.primary[0], note: `For your ${l.label.toLowerCase()}: ${a.note}` })
    }
  }

  // Posture goals: their strength work goes with the lifting, their drills into a stretch part of the day.
  // A goal switched to its corrective program gets the fuller list on up to three lifting days, as in the trials.
  const corrective = new Set(f.postureCorrective ?? [])
  const firstThree = (liftSessions.length ? liftSessions : sessions).slice(0, 3)
  for (const g of posture) {
    const full = g.corrective && corrective.has(g.id)
    for (const w of full ? g.corrective!.strengthen : g.strengthen) {
    const e = w.options.map((id) => EXERCISE_BY_ID[id]).find(fits)
    if (!e) continue
    for (const s of full ? firstThree : firstTwo) {
      const all = [...s.exercises, ...s.blocks.flatMap((b) => b.items)]
      if (all.some((x) => x.exercise.id === e.id)) continue
      const note = `For ${g.label.replace(/ \(.*\)$/, '').toLowerCase()}: ${w.note}`
      if (isLift(e)) {
        s.exercises.push({ exercise: e, sets: w.sets, reps: w.reps, rir: '2–3', rest: '1 min', for: e.primary[0], note })
      } else {
        const block = s.blocks.find((b) => b.kind === 'stretch' || b.kind === 'cooldown')
          ?? (s.blocks[s.blocks.push({ kind: 'cooldown', title: 'Posture work', minutes: 0, items: [] }) - 1])
        block.items.push(holdLine(e, { reps: `${w.sets} × ${w.reps}`, hold: `${w.sets} × ${w.reps}`, note }))
      }
    }
    }
  }

  // Bone strength (the extra, or automatic with osteoporosis or a spine fracture): about 50 impacts on
  // four days, gentlest first, plus a balance drill when the week has no balance day; and, with
  // osteoporosis, a nudge toward heavier sets of 5 on the main leg and hip lifts (LIFTMOR).
  if (boneOn(f, p)) {
    const drills = usableAll.filter((e) => kindOf(e) === 'bone')
    const gentle = f.experience === 'new' || limits.some((l) => l.id === 'spine_fracture')
    const impacts = gentle ? drills.filter((e) => !e.stress?.includes('impact')) : drills
    const balanceDay = week.some((d) => d.includes('balance'))
    const steady = usableAll.filter((e) => kindOf(e) === 'balance')
    const days = [...liftSessions, ...sessions.filter((s) => !liftSessions.includes(s))].slice(0, 4)
    days.forEach((s, i) => {
      // Two impact drills per day, the harder ones (hops, then jumps) once you're past the start.
      const pick = impacts.length <= 2 ? impacts : [impacts[0], impacts[Math.min(impacts.length - 1, 1 + (i % (impacts.length - 1)))]]
      const items = unique(pick).filter((e) => ![...s.exercises, ...s.blocks.flatMap((b) => b.items)].some((x) => x.exercise.id === e.id)).map((e) => holdLine(e))
      if (!balanceDay && boneCondition(f, p) && steady.length && i < 2) items.push(holdLine(steady[Math.min(i, steady.length - 1)], { note: 'For your bones: falls cause most fractures, and balance practice cuts falls.' }))
      if (items.length) s.blocks.push({ kind: 'bone', title: 'Bone loading', minutes: blockMinutes(items), items })
    })
    if (limits.some((l) => l.id === 'osteoporosis') && !limits.some((l) => l.id === 'spine_fracture')) {
      for (const s of firstTwo) {
        const main = s.exercises.find((x) => x.exercise.compound && ['quads', 'hamstrings', 'glutes'].includes(x.exercise.primary[0]) && !x.note)
        if (main) main.note = 'For your bones: once your form is solid (ideally checked by a coach), build up over about 8 weeks to 5 sets of 5 at a heavy weight. That’s what raised bone density in the LIFTMOR trial.'
      }
    }
  }

  // Your own changes to single days: taken out, then added.
  for (const s of sessions) {
    const edit = f.dayEdits?.[String(s.weekday)]
    if (!edit) continue
    applyDayEdit(s, edit, fits, (e) => ({ exercise: e, sets: e.compound ? 3 : 2, for: e.primary[0], added: true, ...prescription(e, f, e.compound ? minRir : 0, false, fiberFor(s.weekday, e.primary[0])) }))
  }

  // Fit the lifting into the time available: trim non-priority sets first, then priority, never below 2.
  let trimmed = false
  for (const s of sessions) {
    const limit = Math.max(25, f.sessionMin)
    const pri = (x: PlannedExercise) => !!x.for && f.priorities.includes(x.for)
    // Add-ons (wall sits, Nordic curls, work for a limitation or posture goal, which all carry a note)
    // and your own additions are kept: you asked for them.
    const keep = (x: PlannedExercise) => !!x.exercise.isometric || !!x.exercise.addOnOnly || !!x.added || !!x.note || !isLift(x.exercise)
    for (let guard = 0; minutesOf(s.exercises) > limit && guard < 200; guard++) {
      const cut = [...s.exercises].filter((x) => x.sets > 2 && !keep(x)).sort((a, b) => Number(pri(a)) - Number(pri(b)) || b.sets - a.sets)[0]
      if (cut) { cut.sets--; trimmed = true; continue }
      // Everything at 2 sets: drop the last non-priority extra exercise for a muscle that has two.
      const extras = s.exercises.filter((x, i) => !keep(x) && !x.head && !(x.for === 'abs' && coreParts(s.parts).abs && coreParts(s.parts).obliques) && s.exercises.findIndex((y) => y.for === x.for) !== i)
      const drop = extras.sort((a, b) => Number(pri(a)) - Number(pri(b)))[0] ?? [...s.exercises].reverse().find((x) => !pri(x) && !keep(x) && !x.head && !(x.for && askedFor(s.parts).has(x.for)))
      if (!drop) break
      s.exercises.splice(s.exercises.indexOf(drop), 1)
      trimmed = true
    }
    timeSession(s)
    s.minutes = (s.exercises.length ? minutesOf(s.exercises) : 0) + s.blocks.reduce((m, b) => m + b.minutes, 0)
  }

  const weekly = weeklySets(sessions, targets)

  const warnings: string[] = []
  const notes: string[] = []
  if (liftSessions.length) {
    const trained = MUSCLES.filter(({ id }) => hits[id] > 0)
    // Muscles nothing fits for: say so rather than silently leaving them out.
    const missing = trained.filter(({ id }) => !usable.some((e) => e.primary[0] === id)).map((m) => m.label.toLowerCase())
    if (missing.length) warnings.push(`Nothing for your ${missing.join(', ')} fits ${activePlace(f).name}’s equipment and your limitations. Tick more equipment, or try another place.`)
    const never = MUSCLES.filter(({ id }) => !hits[id]).map((m) => m.label.toLowerCase())
    if (never.length) warnings.push(`Your week doesn’t train your ${never.join(', ')}. Add a day that covers ${never.length > 1 ? 'them' : 'it'}, or switch a day to full body.`)
    const once = MUSCLES.filter(({ id }) => hits[id] === 1).map((m) => m.label.toLowerCase())
    if (once.length && f.goal !== 'health') notes.push(`Your ${once.join(', ')} ${once.length > 1 ? 'are' : 'is'} trained once a week; twice a week grows muscle more.`)
  }
  if (!equipmentOf(f).length && liftSessions.length) warnings.push('Without equipment, progress by doing harder variations (feet raised, slower lowering, one leg) once you pass the top of the rep range.')
  if (trimmed) warnings.push(`Sets were cut to fit ${f.sessionMin}-minute sessions. Longer sessions or another training day would let every muscle reach its target.`)
  const migraine = hasCondition(p, 'migraine')
  const cardio = migraine
    ? 'Aerobic exercise for 40 minutes, 3 times a week (cycling, brisk walking), as in the migraine trial. Your after-meal walks add to it.'
    : f.goal === 'health' || f.goal === 'recomp' || p.goal === 'lose' || hasCondition(p, 't2d') || hasCondition(p, 'hypertension')
      ? '150–300 minutes a week of moderate cardio. Your two 10-minute walks after lunch and dinner give about 140; add a couple of longer sessions.'
      : 'Keep the after-meal walks on your schedule; together with lifting they work toward the WHO weekly activity target.'

  return { split: layout.name, splitWhy: layout.why, sessions, weekly, trimmed, conditionNotes: rules.flatMap((r) => r.claims), limits, posture, focus, cardio, warnings, notes }
}

// ── What training changes in the meal plan ─────────────────────────

export interface FuelAdvice {
  id: string
  title: string
  text: string
  claim: Claim
  /** A one-tap change to the profile. */
  apply?: { label: string; patch: Partial<Profile> }
  /** Meals in this week's plan that fall short. */
  meals?: { day: string; slot: string; name: string; protein: number }[]
  goTo?: 'plan' | 'sleep'
  convention?: string
}

const ACTIVITY_RANK: Activity[] = ['sedentary', 'light', 'moderate', 'very', 'athlete']
const ACTIVITY_LABEL: Record<Activity, string> = { sedentary: 'Sedentary', light: 'Lightly active', moderate: 'Moderately active', very: 'Very active', athlete: 'Athlete' }

/** The activity level that matches the training plan (the app's activity definitions). */
export function activityFor(f: FitnessSettings): Activity {
  const days = liftDayCount(f)
  if (days >= 6) return 'very'
  if (days >= 4 || (days === 3 && f.sessionMin >= 60)) return 'moderate'
  return 'light'
}

export function fuelAdvice(state: AppState): FuelAdvice[] {
  const p = state.profile
  const f = state.fitness
  const out: FuelAdvice[] = []
  const targets = computeTargets(p)
  const kg = lbToKg(p.weightLb)

  const perKg = targets.protein / kg
  out.push({
    id: 'protein', title: `Protein: ${targets.protein} g a day`,
    text: hasCondition(p, 'ckd')
      ? 'Your protein stays capped for kidney disease even while training. Ask your renal team before raising it.'
      : p.strengthTraining
        ? `Your meal plan already counts your training (about ${perKg.toFixed(1)} g per kg of body weight${p.goal === 'lose' ? ', higher because you are in a calorie deficit' : ''}).`
        : 'Turn on “Use my training in the meal plan” to raise your protein target for lifting.',
    claim: p.goal === 'lose' ? FUEL.deficit : FUEL.protein,
  })

  const want = activityFor(f)
  if (ACTIVITY_RANK.indexOf(p.activity) < ACTIVITY_RANK.indexOf(want)) {
    out.push({
      id: 'activity', title: 'Count the training in your calories',
      text: `${liftDayCount(f)} sessions of ${f.sessionMin} minutes a week fits “${ACTIVITY_LABEL[want]}”, but your profile says “${ACTIVITY_LABEL[p.activity]}”, so your calorie target is too low for this training.`,
      claim: { text: 'Calorie needs are estimated from your resting burn times an activity factor; more training means a higher factor.', evidence: 'moderate', sources: ['mifflin', 'nasem_macros'] },
      apply: { label: `Set to ${ACTIVITY_LABEL[want]}`, patch: { activity: want } },
    })
  }

  if (f.goal === 'hypertrophy' && p.goal === 'lose') {
    out.push({
      id: 'goal', title: 'Building muscle in a deficit is slow',
      text: 'Your meal plan is set to lose weight. To build muscle faster, eat a small surplus; or keep the deficit and choose “Lose fat, keep or build muscle” as your training goal.',
      claim: { text: 'A modest surplus of about 10–20% above maintenance is suggested to build muscle while limiting fat gain.', evidence: 'moderate', sources: ['iraki'] },
      apply: { label: 'Set goal to gain', patch: { goal: 'gain' } },
    })
  }
  if (f.goal === 'recomp' && p.goal !== 'lose') {
    out.push({
      id: 'goal', title: 'Recomposition needs a small deficit',
      text: 'To lose fat while keeping muscle, set your meal plan to lose weight; protein rises to protect muscle.',
      claim: FUEL.deficit,
      apply: { label: 'Set goal to lose', patch: { goal: 'lose' } },
    })
  }

  // Protein at each main meal.
  const floor = 0.3 * kg
  const short: NonNullable<FuelAdvice['meals']> = []
  let counted = 0
  state.plan.forEach((day, d) => {
    for (const slot of ['breakfast', 'lunch', 'dinner'] as const) {
      const e = day[slot]
      const r = e && RECIPE_BY_ID[e.recipe]
      if (!e || !r) continue
      counted++
      const protein = servingTotals(r, e.portion).protein
      if (protein < floor) short.push({ day: DAYS[d], slot, name: r.name, protein: Math.round(protein) })
    }
  })
  out.push({
    id: 'per_meal', title: `About ${Math.round(0.4 * kg)} g protein per meal`,
    text: !counted
      ? 'Plan a week on the Food tab and this checks the protein in each meal.'
      : short.length
        ? `${short.length} of this week’s main meals are under ${Math.round(floor)} g. Swap them on the Food tab, or add Greek yogurt, eggs or a protein shake.`
        : 'Every main meal this week has enough protein.',
    claim: FUEL.perMeal,
    meals: short.slice(0, 6),
    goTo: short.length || !counted ? 'plan' : undefined,
    convention: `Flagging meals under 0.3 g/kg (${Math.round(floor)} g) is this app’s threshold.`,
  })

  out.push({
    id: 'timing', title: p.workoutTime ? `Fuel around your ${formatTime(parseTime(p.workoutTime, 0))} training` : 'Set your training time',
    text: p.workoutTime
      ? 'Your schedule places a snack 1–3 hours before training when no meal falls there.'
      : 'Set your usual training time below and the schedule will put a carb-and-protein snack 1–3 hours before it.',
    claim: FUEL.timing,
  })

  if (!hasCondition(p, 'ckd') && !p.meds.pregnant && f.goal !== 'health') {
    out.push({ id: 'creatine', title: 'Creatine', text: 'Optional: see Health → Supplements for details and cautions.', claim: FUEL.creatine })
  }

  const sleep = analyzeSleep(state.sleepLog, p)
  if (sleep.nights.length && sleep.avgMin < sleep.target.min) {
    out.push({
      id: 'sleep', title: 'Sleep is part of the plan',
      text: `You averaged ${(sleep.avgMin / 60).toFixed(1)} hours. With short sleep, a diet loses more muscle and less fat.`,
      claim: { text: 'On the same calorie deficit, 5.5 hours of sleep instead of 8.5 cut fat loss by 55% and increased lean-mass loss by 60%.', evidence: 'moderate', sources: ['nedeltcheva'] },
      goTo: 'sleep',
    })
  }
  return out
}

// ── Body check-ins ─────────────────────────────────────────────

export interface BodyTrend {
  /** Average weight over the last 7 days and the 7 before, lb. */
  thisWeek?: number
  lastWeek?: number
  waistToHeight?: number
  whtrBand?: 'healthy' | 'increased' | 'high'
  grip?: { latest: number; first: number }
  hang?: { latest: number; first: number }
  /** Latest logged height and how far it is below earlier readings, in cm. */
  height?: { latestIn: number; recentLossCm: number; tallestLossCm: number; flag: boolean }
}

/** Height loss worth raising with a clinician: over 2 cm within 3 years, or over 6 cm from your tallest. */
export const HEIGHT_LOSS_CM = { recent: 2, total: 6 }

const dayDiff = (a: string, b: string) => Math.round((new Date(`${a}T12:00`).getTime() - new Date(`${b}T12:00`).getTime()) / 86_400_000)

/** Weekly weight averages, waist-to-height band (NICE), and grip and hang progress. */
export function bodyTrend(log: BodyCheckIn[], p: Profile, today = new Date()): BodyTrend {
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const sorted = [...log].sort((a, b) => a.date.localeCompare(b.date))
  const avg = (from: number, to: number) => {
    const xs = sorted.filter((e) => e.weightLb !== undefined && dayDiff(now, e.date) >= from && dayDiff(now, e.date) < to).map((e) => e.weightLb!)
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined
  }
  const out: BodyTrend = { thisWeek: avg(0, 7), lastWeek: avg(7, 14) }
  const waist = [...sorted].reverse().find((e) => e.waistIn !== undefined)?.waistIn
  if (waist && p.heightIn > 0) {
    out.waistToHeight = waist / p.heightIn
    out.whtrBand = out.waistToHeight < 0.5 ? 'healthy' : out.waistToHeight < 0.6 ? 'increased' : 'high'
  }
  const series = (k: 'gripKg' | 'hangSec') => {
    const xs = sorted.filter((e) => e[k] !== undefined).map((e) => e[k]!)
    return xs.length ? { first: xs[0], latest: xs[xs.length - 1] } : undefined
  }
  out.grip = series('gripKg')
  out.hang = series('hangSec')

  // Height: compare the latest morning reading with earlier ones (and the profile height, as the
  // tallest you remember). Loss, not gain, is what carries health meaning.
  const heights = sorted.filter((e) => e.heightIn !== undefined)
  const last = heights.at(-1)
  if (last) {
    const earlier = heights.slice(0, -1).filter((e) => dayDiff(last.date, e.date) <= 3 * 365).map((e) => e.heightIn!)
    const recentMax = earlier.length ? Math.max(...earlier) : last.heightIn!
    const tallest = Math.max(p.heightIn || 0, ...heights.map((e) => e.heightIn!))
    const recentLossCm = Math.max(0, (recentMax - last.heightIn!) * 2.54)
    const tallestLossCm = Math.max(0, (tallest - last.heightIn!) * 2.54)
    out.height = { latestIn: last.heightIn!, recentLossCm, tallestLossCm, flag: recentLossCm > HEIGHT_LOSS_CM.recent || tallestLossCm > HEIGHT_LOSS_CM.total }
  }
  return out
}

/** "Chest, Back and Arms": a short list for labels. */
export const muscleList = (ms: Muscle[]) => {
  const names = ms.map((m) => MUSCLE_LABEL[m])
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
