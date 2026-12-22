import type { Claim } from '../data/conditions'
import { EXERCISE_BY_ID, isLift, MUSCLES, type Exercise, type Experience, type Muscle } from '../data/training'
import type { LiftEntry, LoggedSet } from '../types'
import { hasValue, inUnit, logKind } from './lifts'
import { DAYS } from './plan-utils'
import type { PlannedExercise, Program, Session } from './training'

/**
 * How hard each muscle is worked on each training day, and whether it is being overworked.
 *
 * It isn't only a set count. Each set is weighed by what changes how long a muscle takes to
 * recover, and every weight is tied to research or labelled as this app's own choice:
 * - Main muscle or helper: a full set or half a set, as in the weekly totals.
 * - How close to failure: sets to failure take 24–48 h longer to recover (Morán-Navarro 2017).
 * - Long-muscle-length exercises (deep stretch under load) cause more muscle damage (Nosaka 2001).
 * - Very high-rep sets add some fatigue (app convention).
 * - An exercise new to you causes more damage the first times (repeated bout effect, McHugh 2003).
 * - Recovery time differs by muscle and shortens as you train regularly (ACSM 2009, Damas 2016).
 * Your logged sessions are used where they exist: what you actually did in the last few days,
 * how your weekly sets have risen, and whether your best sets are dropping, the main warning
 * sign of not recovering (ECSS/ACSM consensus, Meeusen 2013).
 */

export type Strain = 'watch' | 'over'
export type UseTone = 'none' | 'light' | 'mid' | 'high'
export type Tone = UseTone | Strain

export type FlagKind = 'session' | 'recovery' | 'weekly' | 'spike' | 'performance'

export interface StrainFlag {
  muscle: Muscle
  level: Strain
  kind: FlagKind
  /** Plain and short, e.g. "Quads: about a third recovered from Mon when this starts". */
  text: string
  claim: Claim & { convention?: string }
  /** Recovery flags only: the weekday (0 = Monday) it is still recovering from, and how far along it is (%). */
  from?: number
  recovered?: number
}

/** One exercise's part in a muscle's work that day. */
export interface Contribution {
  exercise: Exercise
  /** Hard sets for this muscle (helpers count half). */
  sets: number
  role: 'main' | 'helper'
  added: boolean
  swappedFrom?: string
  /** New to you: not in your log in the last six weeks. */
  novel: boolean
}

export interface MuscleDay {
  muscle: Muscle
  /** Hard sets (main 1, helper ½). */
  sets: number
  /** Sets weighed by recovery cost. */
  load: number
  /** Unrecovered load carried in from earlier days. */
  carry: number
  tone: Tone
  flags: StrainFlag[]
  from: Contribution[]
}

export interface DayLoad {
  weekday: number
  muscles: Record<Muscle, MuscleDay>
  /** Earlier days came from your log rather than the plan. */
  usesLog: boolean
}

export interface LoadContext {
  experience: Experience
  log: LiftEntry[]
  /** YYYY-MM-DD. */
  today: string
  /** 0 = Monday. */
  todayWeekday: number
}

// ── Research-linked weights ─────────────────────────────────────────

/**
 * Hours to recover from a typical hard session, by muscle (ACSM: 48–72 h; the split by muscle is this
 * app's choice, set so the standard novice plan of full body every other day isn't flagged).
 */
export const RECOVERY_H: Record<Muscle, number> = {
  chest: 54, back: 54, shoulders: 48, biceps: 48, triceps: 48,
  quads: 60, hamstrings: 60, glutes: 60, calves: 48, abs: 48,
}

/** Thresholds (app conventions, each explained in its claim). */
export const LIMITS = {
  sessionWatch: 8, sessionOver: 10,
  /** Recovery: flag when a muscle gets real work while less than this share recovered from a session of at least `carryFrom` load. */
  recoveredWatch: 0.5, carryFrom: 4, carryOver: 6,
  weeklyWatch: 20, weeklyOver: 24,
  spikeRatio: 1.5, spikeSets: 4,
  dropWatch: 0.05,
} as const

export const CLAIMS = {
  session: {
    text: 'With the same weekly sets, spreading them over two or three days grew muscle as well as or better than piling them into one session, so a long run of sets for one muscle in one session adds fatigue for little extra growth. Using two or three different exercises for a muscle is fine, and helps grow all of it.',
    evidence: 'moderate', sources: ['schoenfeld_freq', 'schoenfeld_freq_2019', 'fonseca'],
    convention: `Flagging more than ${LIMITS.sessionWatch} hard sets for one muscle in a session, and more than ${LIMITS.sessionOver} as too many, is this app’s choice.`,
  },
  recovery: {
    text: 'Muscles need about 48–72 hours between hard sessions. Sets taken to failure need up to 24–48 hours longer than sets stopped short, long-stretch exercises cause more muscle damage, and a muscle you train regularly recovers faster than one that is new to the work.',
    evidence: 'moderate', sources: ['acsm_progression', 'moran_navarro', 'nosaka_length', 'mchugh_rbe', 'damas_damage'],
    convention: 'Recovery hours per muscle (48–60 h, 10% longer for beginners and 10% shorter for experienced lifters), the extra cost per set (to failure ×1.25, 1 rep short ×1.1, deep stretch ×1.15, new exercise ×1.2, holds ×0.7) and straight-line recovery between sessions are this app’s estimates from those studies. It flags a muscle trained hard while less than half recovered.',
  },
  weekly: {
    text: 'A review found 12–20 hard sets a week per muscle worked well; going higher didn’t clearly add growth and adds fatigue.',
    evidence: 'moderate', sources: ['baz_valle', 'schoenfeld_volume'],
    convention: `Flagging more than ${LIMITS.weeklyWatch} sets a week, and more than ${LIMITS.weeklyOver} as too many, is this app’s choice.`,
  },
  spike: {
    text: 'ACSM advises raising training volume gradually. New or sharply increased work causes more muscle damage until the muscle adapts (the repeated bout effect).',
    evidence: 'moderate', sources: ['acsm_progression', 'mchugh_rbe'],
    convention: `Flagging a week planned at more than ${LIMITS.spikeRatio}× (and ${LIMITS.spikeSets}+ sets above) what you’ve logged on average lately is this app’s choice.`,
  },
  performance: {
    text: 'A drop in performance that rest doesn’t fix is the main warning sign of overreaching, according to the European and American sports medicine colleges.',
    evidence: 'moderate', sources: ['meeusen_ots'],
    convention: `Flagging a best set more than ${LIMITS.dropWatch * 100}% below the session before, and two drops in a row as too much, is this app’s choice.`,
  },
} satisfies Record<FlagKind, Claim & { convention?: string }>

const LABEL = Object.fromEntries(MUSCLES.map((m) => [m.id, m.label])) as Record<Muscle, string>
const MUSCLE_IDS = MUSCLES.map((m) => m.id)
const DAY_MS = 86_400_000

const fmt = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1))
const firstNum = (s: string): number | null => { const m = /\d+/.exec(s); return m ? Number(m[0]) : null }
const lastNum = (s: string): number | null => { const all = s.match(/\d+/g); return all ? Number(all[all.length - 1]) : null }
const dateMs = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getTime() }
const daysBetween = (a: string, b: string) => Math.round((dateMs(b) - dateMs(a)) / DAY_MS)

/** Extra recovery cost for sets taken close to failure (reps in reserve). */
export function effortFactor(rir: string): number {
  const lo = firstNum(rir)
  if (lo === null) return 1
  const r = (lo + (lastNum(rir) ?? lo)) / 2 // a range like "0–2" averages 1
  return r <= 0.5 ? 1.25 : r < 1.5 ? 1.1 : r >= 3.5 ? 0.85 : 1
}

/** Very high-rep sets add some fatigue (app convention). Holds count a little less (no lowering phase). */
export function repFactor(reps: string, e: Exercise): number {
  if (e.isometric) return 0.7
  const top = lastNum(reps)
  return top !== null && top > 20 ? 1.1 : 1
}

/** How much a muscle's recovery time is scaled by training age: the log beats the setting when there's enough of it. */
function recoveryScale(m: Muscle, ctx: LoadContext, weeksTrained: (m: Muscle) => number): number {
  if (weeksTrained(m) >= 3) return ctx.experience === 'advanced' ? 0.9 : 1
  return ctx.experience === 'new' ? 1.1 : ctx.experience === 'advanced' ? 0.9 : 1
}

// ── History ─────────────────────────────────────────────────────────

/** Lift entries with real sets, by date. */
function liftEntries(log: LiftEntry[]): LiftEntry[] {
  return log.filter((e) => { const ex = EXERCISE_BY_ID[e.exercise]; return ex && isLift(ex) && e.sets.some(hasValue) })
}

/** Sets counted for a muscle from a logged entry (helpers ½). */
function entrySets(e: LiftEntry, m: Muscle): number {
  const ex = EXERCISE_BY_ID[e.exercise]
  const n = e.sets.filter(hasValue).length
  return ex.primary.includes(m) ? n : ex.secondary.includes(m) ? n / 2 : 0
}

/** Best set as estimated one-rep max (Epley) for weighted lifts, else most reps or longest hold. */
function bestOf(e: LiftEntry): number | null {
  const ex = EXERCISE_BY_ID[e.exercise]
  const kind = logKind(ex)
  const vals = inUnit(e, 'kg').sets.map((s: LoggedSet) =>
    kind === 'weight' ? (s.weight !== undefined && s.reps !== undefined ? s.weight * (1 + s.reps / 30) : undefined)
      : kind === 'reps' ? s.reps : s.sec,
  ).filter((v): v is number => v !== undefined && v > 0)
  return vals.length ? Math.max(...vals) : null
}

interface History {
  /** Weeks (of the last 4) in which the muscle was trained. */
  weeksTrained: (m: Muscle) => number
  /** Average weekly sets over the last 4 weeks, if at least 3 of them have logs. */
  avgWeekly: (m: Muscle) => number | null
  /** Exercise ids logged in the last 6 weeks. */
  recent: Set<string>
  /** Enough logging to judge what's new to you. */
  logging: boolean
  /** Exercises whose best set has dropped: [exercise, drop fraction, two in a row]. */
  drops: { exercise: Exercise; drop: number; twice: boolean }[]
  /** Entries from the 3 days before today, if you've logged in the past week. */
  lastDays: LiftEntry[] | null
}

function readHistory(ctx: LoadContext): History {
  const lifts = liftEntries(ctx.log).filter((e) => daysBetween(e.date, ctx.today) >= 0)
  const within = (n: number) => lifts.filter((e) => daysBetween(e.date, ctx.today) < n)
  const last28 = within(28)
  const weekOf = (e: LiftEntry) => Math.floor(daysBetween(e.date, ctx.today) / 7)
  const loggedWeeks = new Set(last28.map(weekOf))
  const weeksTrained = (m: Muscle) => new Set(last28.filter((e) => entrySets(e, m) > 0).map(weekOf)).size
  const avgWeekly = (m: Muscle) => (loggedWeeks.size >= 3 ? last28.reduce((t, e) => t + entrySets(e, m), 0) / 4 : null)
  const recent = new Set(within(42).map((e) => e.exercise))

  const drops: History['drops'] = []
  const byEx = new Map<string, LiftEntry[]>()
  for (const e of within(42)) byEx.set(e.exercise, [...(byEx.get(e.exercise) ?? []), e])
  for (const [id, list] of byEx) {
    const vals = list.sort((a, b) => a.date.localeCompare(b.date)).map(bestOf).filter((v): v is number => v !== null)
    if (vals.length < 2) continue
    const [a, b, c] = vals.slice(-3).reverse() // newest first
    const drop = (b - a) / b
    if (drop > LIMITS.dropWatch) drops.push({ exercise: EXERCISE_BY_ID[id], drop, twice: c !== undefined && (c - b) / c > LIMITS.dropWatch })
  }
  const loggedThisWeek = within(7).length > 0
  return {
    weeksTrained, avgWeekly, recent, logging: lifts.length >= 6, drops,
    lastDays: loggedThisWeek ? lifts.filter((e) => { const d = daysBetween(e.date, ctx.today); return d >= 1 && d <= 3 }) : null,
  }
}

// ── The model ───────────────────────────────────────────────────────

const empty = (m: Muscle): MuscleDay => ({ muscle: m, sets: 0, load: 0, carry: 0, tone: 'none', flags: [], from: [] })

/** Each muscle's sets and weighed load in one session. */
function sessionMuscles(s: Session, h: History): Record<Muscle, MuscleDay> {
  const out = Object.fromEntries(MUSCLE_IDS.map((m) => [m, empty(m)])) as Record<Muscle, MuscleDay>
  for (const x of s.exercises) {
    if (!isLift(x.exercise)) continue
    const e = x.exercise
    const novel = h.logging && !h.recent.has(e.id)
    const cost = effortFactor(x.rir) * repFactor(x.reps, e) * (e.long ? 1.15 : 1) * (novel ? 1.2 : 1)
    for (const [list, role, share] of [[e.primary, 'main', 1], [e.secondary, 'helper', 0.5]] as const) {
      for (const m of list) {
        const md = out[m]
        md.sets += x.sets * share
        md.load += x.sets * share * cost
        md.from.push({ exercise: e, sets: x.sets * share, role, added: !!x.added, swappedFrom: x.swappedFrom, novel })
      }
    }
  }
  return out
}

/** Load per muscle from logged entries (effort taken from the plan when the exercise is in it). */
function loggedLoad(entries: LiftEntry[], program: Program): Partial<Record<Muscle, number>> {
  const rirOf = (id: string) => program.sessions.flatMap((s) => s.exercises).find((x) => x.exercise.id === id)?.rir ?? '1–2'
  const out: Partial<Record<Muscle, number>> = {}
  for (const e of entries) {
    const ex = EXERCISE_BY_ID[e.exercise]
    const cost = effortFactor(rirOf(e.exercise)) * (ex.long ? 1.15 : 1) * (ex.isometric ? 0.7 : 1)
    for (const m of MUSCLE_IDS) {
      const n = entrySets(e, m)
      if (n) out[m] = (out[m] ?? 0) + n * cost
    }
  }
  return out
}

const toneOfSets = (sets: number): UseTone => (sets <= 0 ? 'none' : sets < 3 ? 'light' : sets < 6 ? 'mid' : 'high')

/** The worse of the flags' levels. */
export const worst = (flags: StrainFlag[]): Strain | null =>
  flags.some((f) => f.level === 'over') ? 'over' : flags.length ? 'watch' : null

const addedNote = (from: Contribution[]) => {
  const n = from.filter((c) => c.role === 'main').length
  const mine = from.filter((c) => c.added || c.swappedFrom).length
  return `${n} exercise${n === 1 ? '' : 's'}${mine ? `, ${mine} added or swapped in by you` : ''}`
}

/** Hours each muscle takes to recover from a hard session, for this person's experience and log. */
export function recoveryWindows(ctx: LoadContext): Record<Muscle, number> {
  const { weeksTrained } = readHistory(ctx)
  return Object.fromEntries(MUSCLE_IDS.map((m) => [m, RECOVERY_H[m] * recoveryScale(m, ctx, weeksTrained)])) as Record<Muscle, number>
}

/** Every training day of the week: each muscle's work, carried-over fatigue and flags. */
export function analyzeWeek(program: Program, ctx: LoadContext): Map<number, DayLoad> {
  const h = readHistory(ctx)
  const days = new Map<number, Record<Muscle, MuscleDay>>()
  for (const s of program.sessions) if (s.exercises.some((x) => isLift(x.exercise))) days.set(s.weekday, sessionMuscles(s, h))
  const planned = (wd: number, m: Muscle) => days.get(wd)?.[m].load ?? 0
  const realByAgo = h.lastDays
    ? [1, 2, 3].map((ago) => loggedLoad(h.lastDays!.filter((e) => daysBetween(e.date, ctx.today) === ago), program))
    : null

  const out = new Map<number, DayLoad>()
  for (const [wd, muscles] of days) {
    const usesLog = wd === ctx.todayWeekday && realByAgo !== null
    for (const m of MUSCLE_IDS) {
      const md = muscles[m]
      if (!md.sets) continue
      const window = RECOVERY_H[m] * recoveryScale(m, ctx, h.weeksTrained)
      // Fatigue left from the 3 days before, recovering in a straight line over the recovery window.
      let carry = 0
      let mainSource: { ago: number; left: number; amount: number } | null = null
      for (let ago = 1; ago <= 3; ago++) {
        const before = usesLog ? (realByAgo![ago - 1][m] ?? 0) : planned((wd - ago + 7) % 7, m)
        const left = Math.max(0, 1 - (24 * ago) / window)
        const amount = before * left
        if (amount > 0 && (!mainSource || amount > mainSource.amount)) mainSource = { ago, left, amount }
        carry += amount
      }
      md.carry = carry
      const flags: StrainFlag[] = []
      if (md.sets > LIMITS.sessionWatch) {
        flags.push({ muscle: m, kind: 'session', level: md.sets > LIMITS.sessionOver ? 'over' : 'watch', claim: CLAIMS.session,
          text: `${LABEL[m]}: ${fmt(md.sets)} hard sets in one session (${addedNote(md.from)})` })
      }
      // Real work today: main-muscle sets, or a fair amount of helper work.
      const mainSets = md.from.filter((c) => c.role === 'main').reduce((t, c) => t + c.sets, 0)
      const working = mainSets >= 2 || md.sets >= 3
      const notRecovered = mainSource && mainSource.left > LIMITS.recoveredWatch && mainSource.amount / mainSource.left >= LIMITS.carryFrom
      if (working && mainSource && (notRecovered || carry >= LIMITS.carryOver)) {
        const dayName = usesLog ? `${mainSource.ago === 1 ? 'yesterday' : `${mainSource.ago} days ago`}` : DAYS[(wd - mainSource.ago + 7) % 7]
        const recovered = Math.round((1 - mainSource.left) * 100)
        flags.push({ muscle: m, kind: 'recovery', level: carry >= LIMITS.carryOver ? 'over' : 'watch', claim: CLAIMS.recovery,
          from: (wd - mainSource.ago + 7) % 7, recovered,
          text: `${LABEL[m]}: only about ${recovered}% recovered from ${dayName}${usesLog ? ' (from your log)' : ''}` })
      }
      const week = program.weekly[m]?.sets ?? 0
      if (week > LIMITS.weeklyWatch) {
        flags.push({ muscle: m, kind: 'weekly', level: week > LIMITS.weeklyOver ? 'over' : 'watch', claim: CLAIMS.weekly,
          text: `${LABEL[m]}: ${fmt(week)} hard sets this week` })
      }
      const avg = h.avgWeekly(m)
      if (avg !== null && week > avg * LIMITS.spikeRatio && week - avg >= LIMITS.spikeSets) {
        flags.push({ muscle: m, kind: 'spike', level: 'watch', claim: CLAIMS.spike,
          text: `${LABEL[m]}: ${fmt(week)} sets planned this week, up from about ${fmt(avg)} a week in your log` })
      }
      for (const d of h.drops.filter((x) => x.exercise.primary.includes(m))) {
        flags.push({ muscle: m, kind: 'performance', level: d.twice ? 'over' : 'watch', claim: CLAIMS.performance,
          text: `${LABEL[m]}: your best ${d.exercise.name.toLowerCase()} set fell ${Math.round(d.drop * 100)}%${d.twice ? ', the second drop in a row' : ' last time'}` })
      }
      md.flags = flags
      md.tone = worst(flags) ?? toneOfSets(md.sets)
    }
    out.set(wd, { weekday: wd, muscles, usesLog })
  }
  return out
}

/** The flags that apply to one planned exercise: muscles it trains directly that are overworked that day. */
export function flagsFor(day: DayLoad | undefined, x: PlannedExercise): StrainFlag[] {
  if (!day || !isLift(x.exercise)) return []
  return x.exercise.primary.flatMap((m) => day.muscles[m].flags)
}

// ── The week as a whole ─────────────────────────────────────────────

export type BalanceTone = 'none' | 'under' | 'on' | Strain

export interface WeekMuscle {
  muscle: Muscle
  sets: number
  target: number
  tone: BalanceTone
  /** Days of the week it's trained. */
  days: number
  flags: StrainFlag[]
}

/** How well the week covers each muscle: untrained, under target, on target, or overworked anywhere. */
export function weekBalance(program: Program, week: Map<number, DayLoad>): WeekMuscle[] {
  return MUSCLE_IDS.map((m) => {
    const { sets, target } = program.weekly[m] ?? { sets: 0, target: 0 }
    const flags = [...week.values()].flatMap((d) => d.muscles[m].flags)
    const uniq = flags.filter((f, i) => flags.findIndex((g) => g.text === f.text) === i)
    const trained = [...week.values()].filter((d) => d.muscles[m].sets > 0).length
    const strain = worst(uniq)
    const tone: BalanceTone = strain ?? (sets <= 0 ? 'none' : sets < target * 0.7 ? 'under' : 'on')
    return { muscle: m, sets, target, tone, days: trained, flags: uniq }
  })
}

// ── What a swap would change ───────────────────────────────────────

/** The week with one exercise replaced everywhere the plan uses it (as a real swap would), totals recomputed. */
export function withSwap(program: Program, fromId: string, to: Exercise): Program {
  const sessions = program.sessions.map((s) => ({
    ...s,
    exercises: s.exercises.map((x) => (x.exercise.id === fromId ? { ...x, exercise: to, swappedFrom: x.swappedFrom ?? fromId } : x)),
  }))
  const weekly = Object.fromEntries(MUSCLE_IDS.map((m) => [m, { target: program.weekly[m]?.target ?? 0, sets: 0 }])) as Program['weekly']
  for (const s of sessions) for (const x of s.exercises) {
    if (x.exercise.addOnOnly || !isLift(x.exercise)) continue
    for (const q of x.exercise.primary) weekly[q].sets += x.sets
    for (const q of x.exercise.secondary) weekly[q].sets += x.sets / 2
  }
  return { ...program, sessions, weekly }
}

export const MUSCLE_LABEL = LABEL

/** The context for the app's current state: training age, the log, and today. */
export function loadContext(state: { fitness: { experience: Experience }; liftLog: LiftEntry[] }, now = new Date()): LoadContext {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return { experience: state.fitness.experience, log: state.liftLog, today: d, todayWeekday: (now.getDay() + 6) % 7 }
}
