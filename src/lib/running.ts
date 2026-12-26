import type { Experience } from '../data/training'
import type { CardioType, RunGoal, RunLevel, RunSettings, WeightUnit } from '../types'

// Running sessions for Cardio and HIIT days, sized to how fit you are.
//
// HIIT: the reps that raise VO2 max most keep you near your top effort for a
// long time in total: reps of 2–5 min, or many short 30 s reps with short rests,
// adding up to about 15–20 min of hard work (see the HIIT day claims).
// Cardio: most of the week easy, one harder "tempo" run and one long run
// (the 80/20 pattern), growing your running gently.

export const RUN_DIST_M: Record<RunGoal, number> = { '5k': 5000, '10k': 10000, half: 21097.5, marathon: 42195 }
export const RUN_GOALS: RunGoal[] = ['5k', '10k', 'half', 'marathon']
export const RUN_GOAL_LABEL: Record<RunGoal, string> = { '5k': '5K', '10k': '10K', half: 'Half marathon', marathon: 'Marathon' }
export const RUN_LEVELS: RunLevel[] = ['new', 'some', 'regular', 'trained']
export const RUN_LEVEL_LABEL: Record<RunLevel, string> = {
  new: 'New to running',
  some: 'Can run 10–20 min',
  regular: 'Run most weeks',
  trained: 'Train for races',
}

/** Your running settings, with defaults filled in from the rest of your profile. */
export function runOf(run: RunSettings | undefined, experience: Experience, weightUnit?: WeightUnit): Required<Pick<RunSettings, 'level' | 'unit'>> & RunSettings {
  return { ...run, level: run?.level ?? (experience === 'new' ? 'new' : 'some'), unit: run?.unit ?? (weightUnit === 'lb' ? 'mi' : 'km') }
}

/** A common race-time formula: time grows a little faster than distance. */
export const predictTime = (t1: number, d1: number, d2: number) => t1 * Math.pow(d2 / d1, 1.06)

export interface Paces {
  /** Seconds per km. */
  easy: [number, number]
  threshold: number
  interval: number
  marathon: number
  goal?: number
}

/** Training paces from your current 5K time; null when you haven't given one. */
export function paces(run: RunSettings): Paces | null {
  if (!run.fiveKSec) return null
  const p5 = run.fiveKSec / 5
  const at = (m: number) => predictTime(run.fiveKSec!, 5000, m) / (m / 1000)
  return {
    easy: [p5 * 1.2, p5 * 1.35],
    threshold: at(15000),
    interval: at(3000),
    marathon: at(42195),
    ...(run.goal && run.goalSec ? { goal: run.goalSec / (RUN_DIST_M[run.goal] / 1000) } : {}),
  }
}

/** What your 5K predicts for your goal race, and the 5K your goal time needs. */
export function predictions(run: RunSettings): { goalFromFiveK?: number; fiveKNeeded?: number } {
  if (!run.goal) return {}
  const d = RUN_DIST_M[run.goal]
  return {
    ...(run.fiveKSec && run.goal !== '5k' ? { goalFromFiveK: predictTime(run.fiveKSec, 5000, d) } : {}),
    ...(run.goalSec && run.goal !== '5k' ? { fiveKNeeded: predictTime(run.goalSec, d, 5000) } : {}),
  }
}

const KM_PER_MI = 1.609344

export function fmtTime(sec: number): string {
  const s = Math.round(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export const fmtPace = (secPerKm: number, unit: 'km' | 'mi') => `${fmtTime(unit === 'mi' ? secPerKm * KM_PER_MI : secPerKm)}/${unit}`

/** "25:30", "1:45:00" or plain minutes ("25") to seconds. */
export function parseTime(text: string): number | undefined {
  const t = text.trim()
  if (!t) return undefined
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 60)
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(t)
  if (!m) return undefined
  const [h, mm, ss] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])]
  if (ss >= 60 || (m[1] !== undefined && mm >= 60)) return undefined
  return h * 3600 + mm * 60 + ss
}

/** Distance covered in `min` minutes at `secPerKm`, in your unit. */
const distance = (min: number, secPerKm: number, unit: 'km' | 'mi') => {
  const d = (min * 60) / secPerKm / (unit === 'mi' ? KM_PER_MI : 1)
  return d >= 5 ? String(Math.round(d)) : d.toFixed(1)
}

// ── Session shapes ───────────────────────────────────────────────────────

export interface IntervalSpec {
  reps: number
  /** Timed reps… */
  workSec?: number
  /** …or distance reps (you press "Start break" when you finish the rep). */
  workM?: number
  restSec: number
  sets?: number
  setRestSec?: number
  restMode: 'jog' | 'walk' | 'stand'
  /** The target, e.g. "about 4:50/km" or "hard: a word or two". */
  target?: string
  /** Seconds to get ready (put your gloves on, reach the bag) before the first rep. */
  leadSec?: number
  /** What one rep is called; "rep" when missing. */
  noun?: 'round' | 'burst'
}

export interface RunPart {
  label: string
  minutes: number
  dose: string
  note?: string
  interval?: IntervalSpec
  /** easy = easy jog (or steady cardio), hard = the work reps, walk = walking. */
  move: 'easy' | 'hard' | 'walk'
}

export interface RunSession { title: string; parts: RunPart[]; minutes: number }

interface Rep { reps: number; work: number; unit: 's' | 'm'; rest: number; sets?: number; setRest?: number; restMode: IntervalSpec['restMode'] }

const HIIT: Record<RunLevel, Rep[]> = {
  new: [
    { reps: 10, work: 60, unit: 's', rest: 60, restMode: 'walk' },
    { sets: 2, reps: 8, work: 30, unit: 's', rest: 30, setRest: 180, restMode: 'walk' },
    { reps: 5, work: 120, unit: 's', rest: 120, restMode: 'walk' },
  ],
  some: [
    { reps: 6, work: 120, unit: 's', rest: 120, restMode: 'jog' },
    { sets: 2, reps: 10, work: 30, unit: 's', rest: 30, setRest: 180, restMode: 'jog' },
    { reps: 4, work: 180, unit: 's', rest: 120, restMode: 'jog' },
  ],
  regular: [
    { reps: 4, work: 240, unit: 's', rest: 180, restMode: 'jog' },
    { sets: 3, reps: 13, work: 30, unit: 's', rest: 15, setRest: 180, restMode: 'stand' },
    { reps: 5, work: 180, unit: 's', rest: 120, restMode: 'jog' },
  ],
  trained: [
    { reps: 5, work: 1000, unit: 'm', rest: 150, restMode: 'jog' },
    { sets: 3, reps: 13, work: 30, unit: 's', rest: 15, setRest: 180, restMode: 'stand' },
    { reps: 4, work: 240, unit: 's', rest: 180, restMode: 'jog' },
    { reps: 6, work: 800, unit: 'm', rest: 120, restMode: 'jog' },
  ],
}

const FALLBACK_PACE = 300 // s/km, when we don't know yours
const dur = (s: number) => (s % 60 === 0 ? `${s / 60} min` : s > 60 ? fmtTime(s) : `${s} s`)
const restWord = (m: IntervalSpec['restMode']) => (m === 'stand' ? 'rest' : m)

/** Hard seconds in a rep set, and the total time it takes. */
function repTimes(r: IntervalSpec, pace: number) {
  const work = r.workSec ?? ((r.workM ?? 0) / 1000) * pace
  const sets = r.sets ?? 1
  const hard = work * r.reps * sets
  return { work, hard, total: hard + r.restSec * (r.reps - 1) * sets + (r.setRestSec ?? 0) * (sets - 1) }
}

export function repDose(r: IntervalSpec): string {
  const work = r.workM ? `${r.workM} m` : dur(r.workSec ?? 0)
  const one = `${r.reps} × ${work} hard, ${dur(r.restSec)} ${restWord(r.restMode)}`
  return r.sets && r.sets > 1 ? `${r.sets} sets of ${one} · ${dur(r.setRestSec ?? 180)} easy between sets` : one
}

const HARD_CUE = 'Hard: you can only say a word or two, and the last rep is as fast as the first.'

interface Opts { canRun: boolean; easyOnly?: boolean }

/** A VO2 max interval session for your level; turns come in order across the weeks' HIIT days. */
export function hiitSession(run: RunSettings & { level: RunLevel; unit: 'km' | 'mi' }, occ: number, { canRun }: Opts): RunSession {
  const list = HIIT[run.level]
  const rep = list[occ % list.length]
  const p = paces(run)
  const pace = p?.interval ?? FALLBACK_PACE
  // Without running, distance reps become time.
  const asTime = rep.unit === 'm' && !canRun
  const spec: IntervalSpec = {
    reps: rep.reps,
    ...(rep.unit === 'm' && !asTime ? { workM: rep.work } : { workSec: asTime ? (rep.work >= 1000 ? 240 : 180) : rep.work }),
    restSec: rep.rest,
    ...(rep.sets ? { sets: rep.sets, setRestSec: rep.setRest } : {}),
    restMode: canRun ? rep.restMode : rep.restMode === 'jog' ? 'walk' : rep.restMode,
  }
  const t = repTimes(spec, pace)
  const sets = spec.sets ?? 1
  const maxReps = Math.max(spec.reps, Math.min(spec.reps + 4, Math.round(1200 / (t.work * sets))))
  spec.target = canRun && p
    ? `about ${fmtPace(p.interval, run.unit)}${spec.workSec && spec.workSec <= 60 ? ' or a touch faster' : ''}`
    : 'hard: a word or two'
  const walkWarm = run.level === 'new' || !canRun
  const warm: RunPart = {
    label: 'Warm-up', move: walkWarm ? 'walk' : 'easy', minutes: 10,
    dose: walkWarm ? '10 min, building from easy to brisk' : '10 min easy, then 4 × 20 s strides',
    note: walkWarm ? 'Start slow; finish the last 2 min at a quicker pace.' : 'Strides: quick and relaxed, not a sprint, with a walk back between.',
  }
  const main: RunPart = {
    label: `Intervals: ${spec.sets && spec.sets > 1 ? `${spec.sets} × ${spec.reps} × ${dur(spec.workSec ?? 0)}` : `${spec.reps} × ${spec.workM ? `${spec.workM} m` : dur(spec.workSec ?? 0)}`}`,
    move: 'hard',
    minutes: Math.round(t.total / 60),
    dose: repDose(spec),
    interval: spec,
    note: [
      canRun && p ? `Target ${spec.target}.` : HARD_CUE,
      canRun ? '' : 'A bike, rower or hill walk at the same effort works too.',
      maxReps > spec.reps
        ? `When every rep holds pace, add one next time, up to ${maxReps}${sets > 1 ? ' a set' : ''}. Past that, move up a running level.`
        : 'When every rep holds pace and feels in control, move up a running level.',
    ].filter(Boolean).join(' '),
  }
  const cool: RunPart = { label: 'Cool-down', move: walkWarm ? 'walk' : 'easy', minutes: 5, dose: '5–10 min easy', note: 'Easy jog or walk until your breathing settles.' }
  return { title: 'HIIT', parts: [warm, main, cool], minutes: warm.minutes + main.minutes + cool.minutes }
}

const LONG: Record<RunGoal | 'none', [number, number]> = { none: [50, 60], '5k': [50, 60], '10k': [60, 75], half: [75, 105], marathon: [90, 120] }

/** A steady cardio session for your level; turns come in order across the week's cardio days. */
export const CARDIO_TYPES: { id: CardioType; label: string; detail: string; trainedOnly?: boolean }[] = [
  { id: 'easy', label: 'Easy run', detail: 'A relaxed run at a pace where you can talk' },
  { id: 'long', label: 'Long run', detail: 'The same easy pace, for longer', trainedOnly: true },
  { id: 'tempo', label: 'Tempo run', detail: 'Steady-hard blocks with short jogs between', trainedOnly: true },
  { id: 'walk', label: 'Brisk walk', detail: 'Fast enough that you can talk but not sing' },
  { id: 'stairs', label: 'Stairs', detail: 'Climbing stairs or a step at a steady rhythm' },
  { id: 'bike', label: 'Bike', detail: 'Steady cycling, outside or on a machine' },
  { id: 'row', label: 'Rower', detail: 'Steady strokes on a rowing machine' },
]

/** Steady cardio that isn't running: the same effort and time, whatever the machine. */
function steadySession(level: RunLevel, type: 'walk' | 'stairs' | 'bike' | 'row', extraMin: number): RunSession {
  let [lo, hi]: readonly [number, number] = ({ new: [20, 30], some: [30, 40], regular: [40, 50], trained: [45, 60] } as const)[level]
  if (type === 'walk') [lo, hi] = [Math.max(30, extraMin), Math.max(30, extraMin) + 10]
  if (type === 'stairs') [lo, hi] = level === 'new' ? [10, 15] : [15, 25]
  const label = CARDIO_TYPES.find((x) => x.id === type)!.label
  return {
    title: `Cardio: ${label.toLowerCase()}`, minutes: lo,
    parts: [{ label, move: type === 'walk' ? 'walk' : 'easy', minutes: lo, dose: `${lo}–${hi} min steady`, note: 'A pace where you can talk but not sing. Start and finish with a few easier minutes.' }],
  }
}

export function cardioSession(run: RunSettings & { level: RunLevel; unit: 'km' | 'mi' }, occ: number, { canRun, easyOnly }: Opts, extraMin = 30, type?: CardioType): RunSession {
  if (type === 'walk' || type === 'stairs' || type === 'bike' || type === 'row') return steadySession(run.level, type, extraMin)
  const p = paces(run)
  const u = run.unit
  const easyPace = p ? (p.easy[0] + p.easy[1]) / 2 : undefined
  const km = (lo: number, hi: number) => (easyPace ? ` (≈ ${distance(lo, easyPace, u)}–${distance(hi, easyPace, u)} ${u})` : '')
  const easyNote = `Easy: you can talk in full sentences${p ? ` (${fmtPace(p.easy[0], u)}–${fmtPace(p.easy[1], u)})` : ''}. Most of your running should feel like this.`
  const one = (part: RunPart, title = 'Cardio'): RunSession => ({ title, parts: [part], minutes: part.minutes })

  if (!canRun) {
    const [lo, hi] = ({ new: [20, 30], some: [30, 40], regular: [40, 50], trained: [45, 60] } as const)[run.level]
    return one({ label: 'Steady cardio', move: 'easy', minutes: lo, dose: `${lo}–${hi} min steady`, note: 'A pace where you can talk but not sing. A bike, rower or swim at the same effort works too.' })
  }

  const easy = (lo: number, hi: number, label = 'Easy run'): RunSession =>
    one({ label, move: 'easy', minutes: lo, dose: `${lo}–${hi} min easy${km(lo, hi)}`, note: easyNote })

  if (run.level === 'new') {
    const runWalk = (runSec: number, walkSec: number, reps: number): RunSession => {
      const spec: IntervalSpec = { reps, workSec: runSec, restSec: walkSec, restMode: 'walk', target: 'an easy jog you could talk at' }
      const mins = Math.round(repTimes(spec, FALLBACK_PACE).total / 60)
      const parts: RunPart[] = [
        { label: 'Warm-up', move: 'walk', minutes: 5, dose: '5 min brisk walk' },
        {
          label: `Run-walk: ${reps} × ${dur(runSec)} run`, move: 'hard', minutes: mins,
          dose: `${reps} × ${dur(runSec)} easy jog, ${dur(walkSec)} walk`, interval: spec,
          note: 'Jog slowly enough to talk. Every week or two, run a little longer and walk a little less (1 → 2 → 3 → 5 min). Once you can jog 20–30 min without stopping, change your level to "Can run 10–20 min".',
        },
        { label: 'Cool-down', move: 'walk', minutes: 5, dose: '5 min easy walk' },
      ]
      return { title: 'Cardio', parts, minutes: mins + 10 }
    }
    const turns = [() => runWalk(60, 120, 8), () => one({ label: 'Brisk walk', move: 'walk', minutes: Math.max(30, extraMin), dose: `${Math.max(30, extraMin)}–${Math.max(30, extraMin) + 10} min brisk walk`, note: 'Walk fast enough that you can talk but not sing.' }), () => runWalk(120, 120, 6)]
    return turns[type ? 0 : occ % turns.length]()
  }

  const tempo = (): RunSession => {
    if (easyOnly) return easy(30, 40)
    const [reps, work] = run.level === 'some' ? [2, 480] : run.level === 'regular' ? [2, 720] : [3, 600]
    const spec: IntervalSpec = {
      reps, workSec: work, restSec: 120, restMode: 'jog',
      target: p ? `about ${fmtPace(p.threshold, u)}` : 'comfortably hard: a few words at a time',
    }
    const mins = Math.round(repTimes(spec, FALLBACK_PACE).total / 60)
    const parts: RunPart[] = [
      { label: 'Warm-up', move: 'easy', minutes: 10, dose: '10 min easy' },
      {
        label: `Tempo: ${reps} × ${dur(work)}`, move: 'hard', minutes: mins, dose: `${reps} × ${dur(work)} steady-hard, 2 min jog`, interval: spec,
        note: `Comfortably hard: you can say a few words at a time${p ? `, about ${fmtPace(p.threshold, u)}` : ''}. Even, controlled effort, not a race.`,
      },
      { label: 'Cool-down', move: 'easy', minutes: 5, dose: '5–10 min easy' },
    ]
    return { title: 'Cardio: tempo', parts, minutes: mins + 15 }
  }

  const long = (): RunSession => {
    let [lo, hi] = run.level === 'some' ? [40, 50] : LONG[run.goal ?? 'none']
    if (run.level === 'trained' && run.goal === 'half') hi = 120
    if (run.level === 'trained' && run.goal === 'marathon') [lo, hi] = [105, 150]
    const goalPace = run.goal === 'half' || run.goal === 'marathon'
      ? ` Every other week, run the last 20–30 min at goal pace${p?.goal ? ` (${fmtPace(p.goal, u)})` : ''}.`
      : ''
    return {
      title: 'Cardio: long run',
      minutes: lo,
      parts: [{
        label: 'Long run', move: 'easy', minutes: lo, dose: `${lo}–${hi} min easy${km(lo, hi)}`,
        note: `Same easy effort as your easy runs; slow down on hills.${goalPace} Grow your weekly running gently: big jumps (over about 30% in two weeks) go with more injuries.`,
      }],
    }
  }

  const easyLen: [number, number] = run.level === 'some' ? [25, 30] : run.level === 'regular' ? [30, 45] : [40, 60]
  if (type === 'easy') return easy(...easyLen)
  if (type === 'long') return long()
  if (type === 'tempo') return tempo()
  const turns = run.level === 'some'
    ? [() => easy(...easyLen), long, tempo]
    : [long, () => easy(...easyLen), tempo, () => easy(...easyLen)]
  return turns[occ % turns.length]()
}
