import type { Claim } from '../data/conditions'
import { STRIKE_ARTS } from '../data/striking'
import { isLift, isLiftDay, MUSCLES, type DayPart, type LiftDay, type Muscle, type StrikeArt, type TrainingGoal } from '../data/training'
import type { CardioType, DayEdit, LiftFocus, FitnessSettings, Profile, StrikeType, StrikeTypes } from '../types'
import { analyzeWeek, CLAIMS, LIMITS, recoveryWindows, type DayLoad, type LoadContext, type Strain } from './muscleLoad'
import { DAYS } from './plan-utils'
import { isMuscleDay, moveCardioTypes, sorted } from './dayParts'
import { buildProgram, DAY_MUSCLES, dayMuscles, FIXED, muscleList, SPLITS, weekLayout, type Program } from './training'

/**
 * Checks the rest between training days, and suggests better weeks for the person's goal.
 *
 * The rest check reads the same recovery estimate as the muscle map (muscleLoad.ts). Suggestions
 * keep the number of lifting days the person chose, try other orders, days and splits, build the
 * real program for the best ones, and score each on recovery, how often each muscle is trained,
 * weekly sets and where cardio falls. The research decides what counts; the exact weights are this
 * app's own choice, and small changes never win over the week the person already has.
 */

type PlanClaim = Claim & { convention?: string }

const FREQUENCY_GROWTH: PlanClaim = {
  text: 'For muscle growth, the number of hard sets a week matters most. Training each muscle about twice a week is a good way to fit them in; once the weekly sets are the same, more days add little.',
  evidence: 'strong', sources: ['pelland_dose', 'schoenfeld_freq', 'schoenfeld_freq_2019'],
}

export const PLAN_CLAIMS = {
  rest: {
    text: 'Guidelines leave about 48 hours or more between hard sessions for the same muscle. The rule isn’t absolute: in two small trials (7 and 12 weeks), back-to-back days built similar strength and muscle to spaced days. Spacing mostly helps you perform well in the next session.',
    evidence: 'limited', sources: ['acsm_progression', 'yang_consecutive', 'carvalho_consecutive'],
    convention: CLAIMS.recovery.convention,
  },
  cardio: {
    text: 'Cardio doesn’t stop you building muscle or strength overall. But done right before leg work it cuts what you can lift that day, and strength rose less with no gap between the two than with 6 or 24 hours.',
    evidence: 'moderate', sources: ['schumann_concurrent', 'markov_acute', 'robineau_recovery'],
    convention: 'Also keeping intervals off the day before leg work where it can is this app’s choice.',
  },
} satisfies Record<string, PlanClaim>

/** How often to train each muscle, for each goal. */
export const FREQUENCY_CLAIMS: Record<TrainingGoal, PlanClaim> = {
  hypertrophy: FREQUENCY_GROWTH,
  recomp: FREQUENCY_GROWTH,
  strength: {
    text: 'Strength rises with how often you train a lift each week, with smaller returns from each extra day. Part of that comes from the extra sets: with equal weekly sets the difference was no longer clear.',
    evidence: 'moderate', sources: ['pelland_dose', 'grgic_freq_strength'],
  },
  health: {
    text: 'For health, guidelines ask for strength work for all the major muscles on 2 or more days a week.',
    evidence: 'strong', sources: ['who_activity'],
  },
}

const SCORING_NOTE = 'How much each point counts (recovery first, then how often each muscle is trained, weekly sets and cardio placement) is this app’s choice. A new week is only suggested when it is clearly better than yours.'

// ---------- Rest check ----------

export interface RestIssue {
  weekday: number
  /** The day the muscles are still recovering from; null for intervals on a leg day. */
  from: number | null
  muscles: Muscle[]
  /** Lowest recovery among them, in percent. */
  recovered: number | null
  level: Strain
  /** Measured from what was logged in the last few days, not from the plan. */
  fromLog: boolean
  text: string
  claim: PlanClaim
}

const LEGS: Muscle[] = ['quads', 'hamstrings', 'glutes']
const hasLegs = (day: DayPart[]) => dayMuscles(day.filter(isLiftDay)).some((m) => LEGS.includes(m))
/** Quick work for a small muscle, which doesn't make a day a full lifting day by itself. */
const CORE_PARTS: DayPart[] = ['core', 'abs', 'obliques']
const SMALL: DayPart[] = [...CORE_PARTS, 'biceps', 'triceps', 'calves']
/** The lifts that suggestions may move. Core stays where it is, and so does a day of only small muscles. */
const mainLifts = (day: DayPart[]): LiftDay[] => {
  const lifts = day.filter(isLiftDay)
  return lifts.some((x) => !SMALL.includes(x)) ? lifts.filter((x) => !CORE_PARTS.includes(x)) : []
}
const hasLifts = (day: DayPart[]) => mainLifts(day).length > 0

/** Muscles trained again too soon, day by day, and intervals that share a day with leg work. */
export function restIssues(program: Program, loads: Map<number, DayLoad>): RestIssue[] {
  const out: RestIssue[] = []
  for (const [weekday, day] of loads) {
    const byFrom = new Map<number, RestIssue>()
    for (const { id } of MUSCLES) {
      for (const f of day.muscles[id].flags) {
        if (f.kind !== 'recovery' || f.from === undefined || f.recovered === undefined) continue
        const x = byFrom.get(f.from)
        if (x) {
          x.muscles.push(id)
          x.recovered = Math.min(x.recovered!, f.recovered)
          if (f.level === 'over') x.level = 'over'
        } else {
          byFrom.set(f.from, { weekday, from: f.from, muscles: [id], recovered: f.recovered, level: f.level, fromLog: day.usesLog, text: '', claim: PLAN_CLAIMS.rest })
        }
      }
    }
    for (const x of byFrom.values()) {
      x.text = `${muscleList(x.muscles)} only about ${x.recovered}% recovered from ${DAYS[x.from!]}${day.usesLog ? ' (from your log)' : ''}`
      out.push(x)
    }
  }
  for (const s of program.sessions) {
    if (s.parts.includes('hiit') && hasLegs(s.parts)) {
      out.push({ weekday: s.weekday, from: null, muscles: [], recovered: null, level: 'watch', fromLog: false, claim: PLAN_CLAIMS.cardio,
        text: 'Intervals share the day with leg work. Lift first, or leave 6 hours between them' })
    }
  }
  return out.sort((a, b) => a.weekday - b.weekday)
}

// ---------- Moving a day's own exercise changes along with it ----------

const liftKey = (day: DayPart[]) => mainLifts(day).sort().join('+')

/**
 * Exercise changes belong to a weekday. When its lifts move to another day the changes go with
 * them; changes to lifts the new week no longer has are dropped, and counted.
 */
export function moveDayEdits(from: DayPart[][], to: DayPart[][], edits: Record<string, DayEdit> | undefined): { edits: Record<string, DayEdit>; dropped: number } {
  const real = Object.fromEntries(Object.entries(edits ?? {}).filter(([, e]) => e.add?.length || e.remove?.length))
  const { moved, dropped } = moveWithLifts(from, to, real)
  return { edits: moved, dropped: dropped.length }
}

/** Anything saved per weekday that belongs to that day's lifts, moved along with them. */
function moveWithLifts<T>(from: DayPart[][], to: DayPart[][], saved: Record<string, T> | undefined): { moved: Record<string, T>; dropped: number[] } {
  const out: Record<string, T> = {}
  const used = new Set<number>()
  const waiting: [number, T][] = []
  for (const [key, edit] of Object.entries(saved ?? {})) {
    const wd = Number(key)
    if (!from[wd]) continue
    if (liftKey(from[wd]) === liftKey(to[wd])) {
      out[key] = edit
      used.add(wd)
    } else waiting.push([wd, edit])
  }
  const dropped: number[] = []
  for (const [wd, edit] of waiting) {
    const kind = liftKey(from[wd])
    // Prefer a day whose lifts changed, so a day that kept its lifts also keeps having no changes.
    const same = to.map((_, i) => i).filter((i) => kind && !used.has(i) && liftKey(to[i]) === kind)
    const target = same.find((i) => liftKey(from[i]) !== kind) ?? same[0]
    if (target === undefined) dropped.push(wd)
    else {
      out[String(target)] = edit
      used.add(target)
    }
  }
  return { moved: out, dropped }
}

// ---------- Scoring a week ----------

/**
 * Muscles whose weekly frequency counts: the large groups, plus any the person put first.
 * Shoulders and arms also work in every press and row, so their weekly sets are what count.
 */
const MAIN: Muscle[] = ['chest', 'back', 'quads', 'hamstrings', 'glutes']
/** Hard sets as the main muscle that count as training it that day; helper sets don't. */
const TRAINED_SETS = 2
/** How much better a week must score to be suggested. */
const MARGIN = 1
/** How much better a bigger change must be than a smaller one to be offered too. */
const STEP = 0.5

const timesScore = (goal: TrainingGoal, times: number) => {
  if (times === 0) return -4
  if (times === 1) return goal === 'strength' ? -3 : -2
  if (times === 2) return 0
  return goal === 'strength' ? (times === 3 ? 0.6 : 0.8) : 0.2
}

/** What it costs to have intervals and steady cardio where they are. */
function cardioCost(week: DayPart[][]): number {
  let cost = 0
  week.forEach((day, i) => {
    const next = week[(i + 1) % 7]
    const prev = week[(i + 6) % 7]
    if (day.includes('hiit')) {
      if (hasLegs(day)) cost += 3
      else if (hasLifts(day)) cost += 0.5
      if (hasLegs(next)) cost += 1
      if (hasLegs(prev)) cost += 0.75
      if (next.includes('hiit')) cost += 1.5
    }
    if (day.includes('cardio')) {
      if (hasLegs(day)) cost += 0.75
      else if (hasLifts(day)) cost += 0.25
      if (hasLegs(next)) cost += 0.25
      if (next.includes('cardio')) cost += 0.1
    }
  })
  if (!week.some((d) => !d.length)) cost += 1.5
  return cost
}

interface Evaluated {
  score: number
  issues: RestIssue[]
  /** Muscles flagged as not recovered, counted once per day. */
  tired: number
  times: Record<Muscle, number>
  /** Share of the weekly set targets the week covers, 0–1. */
  covered: number
  clash: boolean
}

function evaluate(f: FitnessSettings, p: Profile, week: DayPart[][], ctx: LoadContext): Evaluated {
  const program = buildProgram(f, p)
  const loads = analyzeWeek(program, ctx)
  const issues = restIssues(program, loads)
  const times = Object.fromEntries(MUSCLES.map((m) => [m.id, 0])) as Record<Muscle, number>
  let score = -cardioCost(week)
  let tired = 0
  for (const day of loads.values()) {
    for (const { id } of MUSCLES) {
      const md = day.muscles[id]
      if (md.from.reduce((t, c) => t + (c.role === 'main' ? c.sets : 0), 0) >= TRAINED_SETS) times[id]++
      for (const flag of md.flags) {
        if (flag.kind === 'recovery') {
          tired++
          score -= flag.level === 'over' ? 3 : 1.5
        } else if (flag.kind === 'session') score -= flag.level === 'over' ? 1.5 : 0.75
      }
    }
  }
  for (const m of new Set([...MAIN, ...f.priorities])) score += timesScore(f.goal, times[m])
  let target = 0
  let done = 0
  for (const { id } of MUSCLES) {
    const w = program.weekly[id]
    if (!w?.target) continue
    target += w.target
    done += Math.min(w.sets, w.target)
    const short = 1 - w.sets / w.target
    if (short > 0.1) score -= short * 2 * (f.priorities.includes(id) ? 2 : 1)
  }
  return { score, issues, tired, times, covered: target ? done / target : 1, clash: issues.some((x) => x.from === null) }
}

// ---------- Candidate weeks ----------

/** The lifts of one training day; combined days stay together. */
type Slot = LiftDay[]
const slotKey = (s: Slot) => [...s].sort().join('+')

/** Every different order of the slots. */
function orders(slots: Slot[]): Slot[][] {
  if (slots.length <= 1) return [slots]
  const out: Slot[][] = []
  const seen = new Set<string>()
  slots.forEach((s, i) => {
    if (seen.has(slotKey(s))) return
    seen.add(slotKey(s))
    for (const rest of orders([...slots.slice(0, i), ...slots.slice(i + 1)])) out.push([s, ...rest])
  })
  return out
}

/** Every way to pick n weekdays. */
function daySets(n: number, start = 0): number[][] {
  if (n === 0) return [[]]
  const out: number[][] = []
  for (let d = start; d <= 7 - n; d++) for (const rest of daySets(n - 1, d + 1)) out.push([d, ...rest])
  return out
}

const MIXES: Record<number, LiftDay[][]> = {
  3: [['upper', 'lower', 'full']],
  4: [['full', 'upper', 'lower', 'full'], ['push', 'pull', 'legs', 'full']],
  5: [['upper', 'lower', 'full', 'upper', 'lower']],
}

/** The person's own days first, then the usual splits for that many days. */
function slotSets(own: Slot[]): Slot[][] {
  const n = own.length
  const kinds: LiftDay[][] = [...(SPLITS[n] ? [SPLITS[n].kinds] : []), FIXED.full(n), FIXED.upper_lower(n), FIXED.ppl(n), ...(MIXES[n] ?? [])]
  const seen = new Set<string>()
  return [own, ...kinds.map((k) => k.map((x): Slot => [x]))].filter((set) => {
    const key = set.map(slotKey).sort().join(' ')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Cost of leaving the week the person already has, so near-ties keep it. */
const changeCost = (old: DayPart[][], next: DayPart[][], newSplit: boolean) =>
  next.reduce((t, day, i) => t + (day.join() !== old[i].join() ? 0.15 : 0) + (hasLifts(day) && !hasLifts(old[i]) ? 0.3 : 0), newSplit ? 0.5 : 0)

/** A quick estimate from which muscles each day covers, to pick the weeks worth building in full. */
function quickScore(days: number[], muscles: Muscle[][], windows: Record<Muscle, number>, goal: TrainingGoal): number {
  let score = 0
  for (const m of MAIN) {
    const on = days.filter((_, i) => muscles[i].includes(m))
    score += timesScore(goal, on.length)
    if (on.length < 2) continue
    on.forEach((d, i) => {
      const gap = ((on[(i + 1) % on.length] - d + 7) % 7) || 7
      const left = Math.max(0, 1 - (24 * gap) / windows[m])
      score -= left > LIMITS.recoveredWatch ? 1.5 : left * 0.5
    })
  }
  return score
}

/** Puts each interval and cardio day where it costs least; everything else that isn't lifting stays put. */
function placeCardio(week: DayPart[][], old: DayPart[][]): DayPart[][] {
  let best = week
  for (const kind of ['hiit', 'cardio'] as const) {
    for (const d of old.map((x, i) => (x.includes(kind) ? i : -1)).filter((i) => i >= 0)) {
      const without = best.map((x, i) => (i === d ? x.filter((y) => y !== kind) : x))
      let low = cardioCost(best)
      let pick = best
      for (let i = 0; i < 7; i++) {
        if (i === d || without[i].includes(kind)) continue
        const next = without.map((x, j) => (j === i ? [...x, kind] : x))
        const cost = cardioCost(next) + 0.25
        if (cost < low - 0.01) {
          low = cost
          pick = next
        }
      }
      best = pick
    }
  }
  return best
}

// ---------- Suggestions ----------

export interface WeekOption {
  /** Whether the lifting days stay on the same weekdays, and whether the sessions themselves change. */
  sameDays: boolean
  newSplit: boolean
  title: string
  week: DayPart[][]
  dayEdits: Record<string, DayEdit>
  cardioType: Record<string, CardioType>
  liftFocus: Record<string, LiftFocus>
  /** Days whose own exercise changes can't be kept. */
  dropped: number
  /** Days whose fine-tuning (muscle parts, training style) can't be kept. */
  droppedFocus: number
  /** Weekdays that change. */
  changed: number[]
  reasons: string[]
  /** What still isn't fully rested in this week. */
  issues: RestIssue[]
}

export interface WeekAdvice {
  options: WeekOption[]
  /** A plain line when the number of lifting days itself is the limit. */
  tip: string | null
  claims: PlanClaim[]
  note: string
}

const TIMES = ['not at all', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'every day']

/** Why a week is better, in plain words. Empty when there's nothing worth changing a week for. */
function reasonsFor(f: FitnessSettings, now: Evaluated, next: Evaluated): string[] {
  const out: string[] = []
  if (next.tired < now.tired) {
    if (next.tired === 0) out.push('Every muscle is more than half recovered before you train it again.')
    else out.push(`Muscles trained before they’ve recovered: ${next.tired} a week instead of ${now.tired}.`)
  }
  const worthMore = (m: Muscle) => next.times[m] > now.times[m] && (now.times[m] < 2 || f.goal === 'strength')
  const groups = new Map<string, Muscle[]>()
  for (const m of new Set([...MAIN, ...f.priorities])) {
    if (!worthMore(m)) continue
    const key = `${now.times[m]}-${next.times[m]}`
    groups.set(key, [...(groups.get(key) ?? []), m])
  }
  for (const [key, ms] of groups) {
    const [a, b] = key.split('-').map(Number)
    out.push(`${muscleList(ms)} trained ${TIMES[b]} a week instead of ${TIMES[a]}.`)
  }
  if (now.clash && !next.clash) out.push('Intervals no longer share a day with leg work.')
  // Slightly fuller set targets are a bonus, not a reason to change a week on their own.
  const fuller = next.covered - now.covered
  if (fuller >= (out.length ? 0.05 : 0.2)) {
    out.push(`Covers ${Math.round(next.covered * 100)}% of your weekly set targets instead of ${Math.round(now.covered * 100)}%.`)
  }
  return out
}

/** From the smallest change to the biggest. */
const TITLES = ['Same sessions, new order', 'Same lifting days, different sessions', 'Same sessions, new days', 'New days and sessions']
const groupOf = (c: { same: boolean; newSplit: boolean }) => (c.same ? 0 : 2) + (c.newSplit ? 1 : 0)

/**
 * Up to three better weeks with the same number of lifting days, smallest change first.
 * No options means the week is already well spaced.
 */
export function suggestWeeks(f: FitnessSettings, p: Profile, context: LoadContext): WeekAdvice | null {
  if (f.customProgram) return null
  const old = weekLayout(f).map(sorted)
  const own = old.map(mainLifts).filter((d) => d.length)
  const n = own.length
  if (!n) return null
  const claims: PlanClaim[] = [PLAN_CLAIMS.rest, FREQUENCY_CLAIMS[f.goal]]
  if (old.some((d) => d.includes('hiit') || d.includes('cardio'))) claims.push(PLAN_CLAIMS.cardio)
  const tip = n === 1 ? 'With one lifting day, each muscle is trained once a week at most. A second day would let you train each one twice.'
    : n === 7 ? 'You lift every day. Taking one day off gives every muscle more time to recover.'
      : null
  const advice = (options: WeekOption[]): WeekAdvice => ({ options, tip, claims, note: SCORING_NOTE })
  // With a session every day there is no spacing left to improve; one fewer day is the real fix.
  if (n === 7) return advice([])

  // Judge the plan itself, not what was lifted this week: no day counts as today.
  const ctx: LoadContext = { ...context, todayWeekday: -1 }
  const windows = recoveryWindows(ctx)
  const ownDays = old.map((d, i) => (hasLifts(d) ? i : -1)).filter((i) => i >= 0)
  const base = old.map((d) => d.filter((x) => !mainLifts(d).some((y) => y === x)))
  const allDays = daySets(n)

  // Stage 1: a quick score for every order on every set of days; the best few of each split go on.
  type Candidate = { week: DayPart[][]; same: boolean; newSplit: boolean; quick: number }
  const shortlist: Candidate[] = []
  slotSets(own).forEach((set, si) => {
    const best: Record<'same' | 'moved', Candidate[]> = { same: [], moved: [] }
    for (const order of orders(set)) {
      const muscles = order.map((s) => dayMuscles(s))
      for (const days of allDays) {
        const same = days.every((d, i) => d === ownDays[i])
        const list = best[same ? 'same' : 'moved']
        const keep = same ? 2 : 3
        const rough = quickScore(days, muscles, windows, f.goal)
        if (list.length === keep && rough <= list[keep - 1].quick) continue
        const week = base.map((d, i): DayPart[] => (days.includes(i) ? sorted([...order[days.indexOf(i)], ...d.filter((x) => CORE_PARTS.includes(x) || !isMuscleDay(x) || !muscles[days.indexOf(i)].includes(DAY_MUSCLES[x][0]))]) : [...d]))
        const quick = rough - changeCost(old, week, si > 0)
        if (list.length === keep && quick <= list[keep - 1].quick) continue
        list.push({ week, same, newSplit: si > 0, quick })
        list.sort((a, b) => b.quick - a.quick)
        list.length = Math.min(list.length, keep)
      }
    }
    shortlist.push(...best.same, ...best.moved)
  })

  // Stage 2: build the real program for the shortlist and score it properly.
  const now = evaluate(f, p, old, ctx)
  const best = new Map<number, WeekOption & { score: number }>()
  for (const [group, limit] of [[0, 3], [1, 5], [2, 3], [3, 6]] as const) {
    const picked = shortlist.filter((c) => groupOf(c) === group).sort((a, b) => b.quick - a.quick).slice(0, limit)
    for (const c of picked) {
      const week = placeCardio(c.week, old)
      const changed = week.map((d, i) => (d.join() !== old[i].join() ? i : -1)).filter((i) => i >= 0)
      if (!changed.length) continue
      const { edits, dropped } = moveDayEdits(old, week, f.dayEdits)
      const { moved: liftFocus, dropped: lost } = moveWithLifts(old, week, f.liftFocus)
      const cardioType = moveCardioTypes(old, week, f.cardioType)
      const next = evaluate({ ...f, layout: 'custom', week, dayEdits: edits, cardioType, liftFocus }, p, week, ctx)
      const score = next.score - changeCost(old, week, c.newSplit)
      if (score < now.score + MARGIN || score <= (best.get(group)?.score ?? -Infinity)) continue
      const reasons = reasonsFor(f, now, next)
      if (!reasons.length) continue
      best.set(group, { sameDays: c.same, newSplit: c.newSplit, title: TITLES[group], week, dayEdits: edits, cardioType, liftFocus, dropped, droppedFocus: lost.length, changed, reasons, issues: next.issues, score })
    }
  }
  // Smallest change first; each bigger change has to earn its place over the ones before it.
  const options: WeekOption[] = []
  let bar = -Infinity
  for (const group of [0, 1, 2, 3]) {
    const o = best.get(group)
    if (!o || o.score < bar + STEP) continue
    bar = o.score
    const { score: _, ...option } = o
    options.push(option)
  }
  return advice(options.slice(0, 3))
}

// ---------- Hints while choosing a day ----------

/** The muscles a day type is really about, without the helpers it also touches. */
const CORE: Record<LiftDay, Muscle[]> = {
  ...DAY_MUSCLES,
  full: ['quads', 'back', 'chest', 'hamstrings', 'glutes'],
  upper: ['back', 'chest', 'shoulders'],
  lower: ['quads', 'hamstrings', 'glutes'],
  push: ['chest', 'shoulders', 'triceps'],
  pull: ['back', 'biceps'],
  legs: ['quads', 'hamstrings', 'glutes'],
}

export interface PartHint {
  /** The day before is still being recovered from, the day after needs these muscles, or the day itself clashes. */
  when: 'before' | 'after' | 'same'
  text: string
}

/**
 * What to know before adding this to a day: muscles still tired from the day before, muscles
 * due again the day after, or intervals landing on leg work. Null when nothing clashes.
 */
export function partHint(part: DayPart, weekday: number, week: DayPart[][], loads: Map<number, DayLoad>, windows: Record<Muscle, number>): PartHint | null {
  if (part === 'hiit') return hasLegs(week[weekday]) ? { when: 'same', text: 'shares the day with leg work' } : null
  // Punches and kicks both start from the legs.
  const works = part === 'boxing' || part === 'muaythai' ? LEGS : isLiftDay(part) ? CORE[part] : null
  if (!works) return null
  const clash = (day: number) => {
    const other = loads.get(day)
    return other ? works.filter((m) => other.muscles[m].load >= LIMITS.carryFrom && 1 - 24 / windows[m] > LIMITS.recoveredWatch) : []
  }
  const before = (weekday + 6) % 7
  const tired = clash(before)
  if (tired.length) return { when: 'before', text: `${muscleList(tired)} still recovering from ${DAYS[before]}` }
  const after = (weekday + 1) % 7
  const due = clash(after)
  return due.length ? { when: 'after', text: `${muscleList(due)} trained again on ${DAYS[after]}` } : null
}

// ---------- Fitting boxing and Muay Thai into a week ----------

export type StrikeGoal = 'punch' | 'kick' | 'both'
export interface StrikePlan {
  /** Weekdays with heavy, full-effort work, at least one day apart, and the lighter speed day. */
  power: [number, number]
  speed: number
  arts: StrikeArt[]
  week: DayPart[][]
  strikeType: Record<string, StrikeTypes>
}

const isStrike = (x: DayPart) => STRIKE_ARTS.some((a) => a === x)
export const withoutStrikes = (week: DayPart[][]) => week.map((d) => d.filter((x) => !isStrike(x)))
/** Which arts the week holds, if any. */
export const strikeArtsIn = (week: DayPart[][]): StrikeArt[] => STRIKE_ARTS.filter((a) => week.some((d) => d.includes(a)))

/**
 * Two power days and one speed day, placed where the legs are freshest. Power days are 48 hours or
 * more apart, like the trials, and stay off the days around leg training unless they share it.
 */
export function strikePlan(f: FitnessSettings, program: Program, goal: StrikeGoal): StrikePlan {
  const arts: StrikeArt[] = goal === 'punch' ? ['boxing'] : goal === 'kick' ? ['muaythai'] : ['boxing', 'muaythai']
  const week = withoutStrikes(weekLayout(f))
  const lifts = (d: number) => program.sessions.find((s) => s.weekday === (d + 7) % 7)?.exercises.filter((x) => isLift(x.exercise)) ?? []
  const legDay = (d: number) => lifts(d).filter((x) => x.exercise.primary.some((m) => LEGS.includes(m))).reduce((n, x) => n + x.sets, 0) >= 3
  // With a loaded program, the normal plan's lifting days aren't being done.
  const busy = (d: number) => lifts(d).length > 0 || week[d].some((x) => !f.customProgram || !isLiftDay(x))
  const powerCost = (d: number) => (legDay(d) ? 1 : lifts(d).length ? 1.5 : 0) + (legDay(d) ? 0 : (legDay(d - 1) ? 2 : 0) + (legDay(d + 1) ? 1.5 : 0)) + (week[d].includes('hiit') ? 2 : 0)
  const speedCost = (d: number) => (legDay(d) ? 2 : lifts(d).length ? 0 : 0.5) + (legDay(d - 1) ? 0.75 : 0) + (week[d].includes('hiit') ? 1 : 0)
  let best: { cost: number; a: number; b: number; c: number } | null = null
  for (let a = 0; a < 7; a++) for (let b = a + 2; b < 7; b++) {
    if (a + 7 - b < 2) continue
    for (let c = 0; c < 7; c++) {
      if (c === a || c === b) continue
      const rest = [0, 1, 2, 3, 4, 5, 6].filter((d) => !busy(d) && d !== a && d !== b && d !== c).length
      // Speed work the day before a power day would take the edge off it.
      const cost = powerCost(a) + powerCost(b) + speedCost(c) + (rest ? 0 : 3) + (c === (a + 6) % 7 || c === (b + 6) % 7 ? 0.5 : 0) + (Math.min(b - a, a + 7 - b) === 3 ? 0 : 0.25)
      if (!best || cost < best.cost - 0.001) best = { cost, a, b, c }
    }
  }
  const { a, b, c } = best!
  const type = (t: StrikeType) => Object.fromEntries(arts.map((x) => [x, t])) as StrikeTypes
  return {
    power: [a, b], speed: c, arts,
    week: week.map((d, i) => (i === a || i === b || i === c ? sorted([...d, ...arts]) : d)),
    strikeType: { [a]: type('power'), [b]: type('power'), [c]: type('speed') },
  }
}
