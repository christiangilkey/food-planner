import { ART_LABEL, phaseOf, STRIKE_WEEKS, strikeType, type StrikePhase } from '../data/striking'
import { EXERCISE_BY_ID, isLift, type Exercise, type StrikeArt } from '../data/training'
import type { StrikeType } from '../types'
import type { IntervalSpec } from './running'
import type { PlannedExercise } from './training'

/**
 * Boxing and Muay Thai sessions. Each one is put together from the protocols in data/striking.ts,
 * sized by the week of the 8-week plan, and only uses what fits the person's equipment and body.
 */

// ---------- Which week of the plan it is ----------

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** The Monday of this week, plus or minus some weeks, as YYYY-MM-DD. */
export const monday = (now = new Date(), weeks = 0) =>
  isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + weeks * 7))

/** The week of the plan (1–8) and how many times it has been round. Without a start date it's week 1. */
export function strikeWeek(start: string | undefined, now = new Date()): { week: number; round: number } {
  if (!start) return { week: 1, round: 1 }
  const [y, m, d] = start.split('-').map(Number)
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000)
  const n = Math.max(0, Math.floor(days / 7))
  return { week: (n % STRIKE_WEEKS) + 1, round: Math.floor(n / STRIKE_WEEKS) + 1 }
}

/** What a day holds when no type is picked: power, speed, power, so the week always has power work. */
export const defaultType = (turn: number): StrikeType => (turn % 3 === 1 ? 'speed' : 'power')

// ---------- Building one session ----------

export interface StrikeContext {
  art: StrikeArt
  type: StrikeType
  week: number
  /** Which of its kind this is in the week; odd ones use the second set of exercises. */
  turn: number
  /** Fits the equipment, the limitations and the health settings. */
  ok: (e: Exercise) => boolean
  /** Applies the person's own swap. */
  swap: (e: Exercise, taken: PlannedExercise[]) => Exercise
  beginner: boolean
  /** Fewest reps to leave in the tank, from health conditions and limitations. */
  minRir: number
  /** Why there's no all-out work, if there isn't: a heart condition, pregnancy, recent surgery… */
  gentle?: string
  /** High blood pressure: no long, hard pushes against a wall. */
  noStrain: boolean
  /** Lifts and other striking work already on the day. */
  taken: PlannedExercise[]
  /** The other art comes first on the same day, so the warm-up, squats and jumps are done. */
  second: boolean
  /** Another day of the week trains the chest and back. */
  upperElsewhere: boolean
}

export interface StrikeSession { title: string; items: PlannedExercise[]; note?: string }

const HEAVY: Record<StrikeArt, Record<StrikePhase, { sets: number; reps: string; rir: number; rest: string }>> = {
  boxing: {
    learn: { sets: 3, reps: '8', rir: 3, rest: '2 min' }, strength: { sets: 4, reps: '5', rir: 1, rest: '3 min' },
    power: { sets: 4, reps: '4', rir: 2, rest: '3 min' }, test: { sets: 2, reps: '5', rir: 3, rest: '2 min' },
  },
  muaythai: {
    learn: { sets: 3, reps: '8', rir: 4, rest: '2 min' }, strength: { sets: 4, reps: '6', rir: 3, rest: '2 min' },
    power: { sets: 5, reps: '5', rir: 2, rest: '2 min' }, test: { sets: 2, reps: '5', rir: 4, rest: '2 min' },
  },
}
/** Best fit first; the bodyweight ones at the end mean there is always something. */
const HEAVY_LIFTS: Record<StrikeArt, [string[], string[]]> = {
  boxing: [
    ['trap_deadlift', 'squat', 'rdl', 'smith_squat', 'leg_press', 'db_rdl', 'goblet', 'trx_squat', 'bw_split_squat', 'box_squat', 'single_rdl', 'glute_bridge'],
    ['lateral_lunge', 'split_squat', 'reverse_lunge', 'squat', 'leg_press', 'goblet', 'bw_split_squat', 'trx_squat', 'box_squat', 'glute_bridge'],
  ],
  muaythai: [
    ['squat', 'smith_squat', 'leg_press', 'goblet', 'trx_squat', 'bw_split_squat', 'box_squat', 'glute_bridge'],
    ['split_squat', 'reverse_lunge', 'lateral_lunge', 'step_up', 'leg_press', 'goblet', 'bw_split_squat', 'trx_squat', 'box_squat', 'glute_bridge'],
  ],
}
const JUMPS: Record<StrikeArt, [string[], string[]]> = {
  boxing: [['broad_jump', 'jump_landing', 'low_hop'], ['lateral_bound', 'broad_jump', 'jump_landing', 'low_hop']],
  muaythai: [['split_jump', 'jump_landing', 'broad_jump', 'low_hop'], ['lateral_bound', 'jump_landing', 'broad_jump', 'low_hop']],
}
const JUMP_DOSE: Record<StrikePhase, { sets: number; reps: number }> = { learn: { sets: 3, reps: 3 }, strength: { sets: 3, reps: 5 }, power: { sets: 4, reps: 4 }, test: { sets: 2, reps: 3 } }
const THROW_DOSE: Record<StrikePhase, { sets: number; reps: number }> = { learn: { sets: 2, reps: 6 }, strength: { sets: 3, reps: 8 }, power: { sets: 3, reps: 5 }, test: { sets: 2, reps: 5 } }
const SINGLES: Record<StrikePhase, { sets: number; reps: number }> = { learn: { sets: 3, reps: 5 }, strength: { sets: 4, reps: 3 }, power: { sets: 4, reps: 3 }, test: { sets: 3, reps: 3 } }

const LEGS = ['quads', 'hamstrings', 'glutes']
/** A squat, hinge or lunge the day already has. */
const legLift = (x: PlannedExercise) => isLift(x.exercise) && x.exercise.compound && LEGS.includes(x.exercise.primary[0])

export function strikeSession(c: StrikeContext): StrikeSession {
  const phase = phaseOf(c.week).id
  const variant = c.turn % 2
  const boxing = c.art === 'boxing'
  const items: PlannedExercise[] = []
  const pick = (ids: string[], among: 'lift' | 'any' = 'any') => {
    const used = [...c.taken, ...items]
    const e = ids.map((id) => EXERCISE_BY_ID[id]).find((x) => x && c.ok(x) && !used.some((y) => y.exercise.id === x.id || y.swappedFrom === x.id))
    if (!e) return undefined
    const mine = c.swap(e, used)
    return { from: e, e: among === 'lift' && !isLift(mine) ? e : mine }
  }
  const put = (p: { from: Exercise; e: Exercise }, x: Omit<PlannedExercise, 'exercise'>) =>
    items.push({ exercise: p.e, ...(p.e !== p.from ? { swappedFrom: p.from.id } : {}), ...x })
  /** Fast work: not taken near failure, so it shows a dose instead of reps in reserve. `dose` is one set. */
  const fast = (ids: string[], sets: number, dose: string, rest: string, about?: string | ((e: Exercise) => string | undefined), label?: string) => {
    const p = pick(ids)
    if (!p) return
    const note = typeof about === 'function' ? about(p.e) : about
    const one = p.e.id === 'plank' ? dose.replace(' each side', '') : dose
    if (isLift(p.e)) put(p, { sets, reps: one, rir: '—', rest, for: p.e.primary[0], ...(note ? { note } : {}) })
    else put(p, { sets, reps: `${sets} × ${one}`, hold: `${sets} × ${one}`, rir: '—', rest, ...(note ? { note } : {}), ...(label ? { label } : {}) })
  }
  const lift = (ids: string[], d: { sets: number; reps: string; rir: number; rest: string }, note?: string) => {
    const p = pick(ids, 'lift')
    if (!p) return
    const rir = Math.max(d.rir, c.minRir, c.beginner ? 2 : 0)
    // With only your body weight, more reps make up for the missing load.
    const light = p.e.gear.every((g) => g === 'bodyweight' || g === 'suspension' || g === 'bench')
    const reps = light ? '8–12' : d.reps
    put(p, {
      sets: d.sets, reps: p.e.isometric ? '20–30 s hold' : `${reps}${p.e.unilateral ? ' each side' : ''}`,
      rir: p.e.isometric ? '—' : `${rir}–${rir + 1}`, rest: d.rest, for: p.e.primary[0], ...(note ? { note } : {}),
    })
  }
  const interval = (ids: string[], label: string, dose: string, spec: IntervalSpec, note: string) => {
    const p = pick(ids)
    if (p) put(p, { sets: 1, reps: dose, hold: dose, rir: '—', rest: '—', label, note, interval: { ...spec, leadSec: 10 } })
  }
  const side = (id: string) => (EXERCISE_BY_ID[id]?.unilateral || ['lateral_bound', 'split_jump'].includes(id) ? ' each side' : '')
  const has = (id: string) => c.ok(EXERCISE_BY_ID[id])

  // The shadowboxing item is reused for the main work, so the warm-up is added at the end.
  const warmup = (note: string): PlannedExercise =>
    ({ exercise: EXERCISE_BY_ID.shadow_box, sets: 1, reps: '5 min', hold: '5 min, building up', rir: '—', rest: '—', label: 'Warm-up: easy shadowboxing', note })
  const WARM = boxing ? 'Loosen your shoulders and hips, then finish with a few fast punches.' : 'Add 10 easy leg swings each way, then a few slow kicks on each side.'

  if (c.gentle) {
    interval(['shadow_box'], 'Easy shadowboxing', '4 × 2 min, 1 min between', { reps: 4, workSec: 120, restSec: 60, restMode: 'walk', noun: 'round' },
      `${c.gentle} Keep to a pace you can talk at.`)
    return { title: `${ART_LABEL[c.art]} (easy)`, items }
  }

  const title = `${ART_LABEL[c.art]} · ${strikeType(c.art, c.type).label}`

  if (c.type === 'rounds') {
    if (boxing) {
      const n = c.beginner ? { learn: 3, strength: 4, power: 5, test: 3 }[phase] : { learn: 4, strength: 5, power: 6, test: 3 }[phase]
      const min = c.beginner || phase === 'learn' ? 2 : 3
      interval(['bag_punch', 'shadow_box'], 'Boxing rounds', `${n} × ${min} min, 1 min between`, { reps: n, workSec: min * 60, restSec: 60, restMode: 'walk', noun: 'round' },
        'First round jabs only, second round jab and cross, third round add hooks. After that, mix them and keep your feet moving.')
    } else {
      const n = c.beginner ? { learn: 5, strength: 7, power: 8, test: 5 }[phase] : { learn: 6, strength: 8, power: 10, test: 6 }[phase]
      interval(['bag_kick', 'shadow_kick', 'bag_punch', 'shadow_box'], '30-second rounds', `${n} × 30 s hard, 30 s easy`, { reps: n, workSec: 30, restSec: 30, restMode: 'walk', noun: 'round' },
        'Mix kicks and punches, and switch your lead leg every round. Slow down if your form slips.')
    }
    return { title, items: c.second ? items : [warmup(WARM), ...items] }
  }

  if (c.type === 'speed') {
    if (boxing) {
      const [sets, reps] = c.beginner ? { learn: [2, 8], strength: [3, 10], power: [3, 12], test: [2, 8] }[phase] : { learn: [2, 10], strength: [3, 14], power: [3, 14], test: [1, 14] }[phase]
      interval(['bag_punch', 'shadow_box'], phase === 'learn' ? 'Fast bursts' : 'All-out bursts', `${sets} × (${reps} × 3 s), 10 s between, 1 min between sets`,
        { reps, sets, workSec: 3, restSec: 10, setRestSec: 60, restMode: 'stand', noun: 'burst' },
        `${phase === 'learn' ? 'Throw fast, loose straight punches for 3 seconds. Save all-out effort for week 3.' : 'Throw straight punches as fast and hard as you can for 3 seconds, then breathe and stay light on your feet.'} Stop if your hands slow down a lot.`)
      fast(['woodchop', 'mb_side_throw', 'bird_dog', 'dead_bug'], phase === 'test' ? 2 : 3, '10 each side', '1 min', 'Moving core work: quick but controlled.')
    } else {
      const sets = phase === 'learn' || phase === 'test' ? 2 : 3
      fast(['band_kick', 'bag_kick', 'shadow_kick'], sets, '6 each leg', '3 min',
        `${phase === 'learn' ? 'Fast but controlled, with your normal form.' : 'Every kick at full speed, with your normal form.'} Rest up to 30 seconds between kicks.${has('band_kick') && phase === 'power' ? ' Use a slightly stronger band than in the first weeks.' : ''}`)
      if (!c.second) {
        const j = JUMP_DOSE[phase]
        const id = JUMPS.muaythai[variant].find(has)
        fast(JUMPS.muaythai[variant], j.sets, `${j.reps}${id ? side(id) : ''}`, '1–2 min', 'Jump as high or as far as you can, and land softly.')
      }
      fast(['teep'], 2, '6 each leg', '1 min', 'Snap the knee up, then push fast.')
    }
    return { title, items: c.second ? items : [warmup(WARM), ...items] }
  }

  // ---------- Power ----------
  const legsDone = c.taken.some(legLift)
  const strikes = boxing ? 'punches with each hand' : 'kicks with each leg'
  const paired = phase === 'power' && !legsDone
  if (!legsDone) {
    lift(HEAVY_LIFTS[c.art][variant], { ...HEAVY[c.art][phase], ...(paired ? { rest: '30 s' } : {}) }, [
      phase === 'learn' ? 'Keep it light enough that every rep looks the same.' : phase === 'test' ? 'An easy week: keep some speed in every rep.' : 'Lift as fast as you can, and end the set when the weight starts to slow down.',
      paired ? `After each set, rest 30 seconds, then do one set of the hard single ${boxing ? 'punches' : 'kicks'} below.` : '',
    ].filter(Boolean).join(' '))
  }
  // Paired with the heavy lift, so there's one set of strikes for each of its sets.
  const one = paired ? { ...SINGLES[phase], sets: HEAVY[c.art][phase].sets } : SINGLES[phase]
  const each = boxing ? 'each hand' : 'each leg'
  fast(boxing ? ['bag_punch', 'shadow_box'] : ['bag_kick', 'shadow_kick', 'shadow_box'], one.sets, `${one.reps} ${each}`, paired ? HEAVY[c.art][phase].rest : phase === 'learn' ? '1 min' : '1–2 min',
    phase === 'learn' ? 'Half power. Think about your feet and hips, not how hard you hit.'
      : paired ? `One set after each heavy set: ${one.reps} all-out ${strikes}. Then take the full rest.`
        : `One all-out ${boxing ? 'punch' : 'kick'} at a time. Reset your stance before the next.`,
    `Hard single ${boxing ? 'punches' : 'kicks'}`)
  if (!c.second) {
    const j = JUMP_DOSE[phase]
    const ids = JUMPS[c.art][variant]
    const id = ids.find((x) => has(x) && ![...c.taken, ...items].some((y) => y.exercise.id === x))
    fast(ids, j.sets, `${j.reps}${id ? side(id) : ''}`, '1–2 min', phase === 'learn' ? 'Half effort. Get the soft landing right first.' : 'Full effort on every jump, and land softly.')
  }
  if (boxing) {
    const t = THROW_DOSE[phase]
    fast(variant ? ['mb_side_throw', 'mb_punch_throw', 'band_punch'] : ['mb_punch_throw', 'band_punch'], t.sets, `${t.reps} each side`, '1–2 min', 'Light and fast. The study used a 3 kg (7 lb) ball.')
    if (variant && !c.noStrain && phase !== 'test') {
      const sec = phase === 'learn' ? 15 : 30
      fast(['iso_punch'], 3, `${sec} s each hand`, '1 min', 'Push hard, but keep breathing.')
    } else {
      fast(['landmine_punch', 'band_punch'], phase === 'test' ? 2 : 3, '6 each side', '1–2 min', 'Fast on the way out, slow on the way back.')
    }
  } else if (variant) {
    fast(['band_kick'], phase === 'test' ? 2 : 3, '5 each leg', '2 min', 'Light band, full speed, normal form.')
  } else {
    fast(['teep'], 3, '5 each leg', '1 min', 'Drive it with your hips.')
  }
  // Core holds go with force, moving core work with speed. After boxing, only the inner-thigh one is worth adding.
  if (boxing) {
    fast(variant ? ['woodchop', 'bird_dog', 'dead_bug'] : ['pallof', 'side_plank', 'plank'], phase === 'test' ? 2 : 3, variant ? '10 each side' : has('pallof') ? '10 each side, slow' : '30 s each side', '1 min')
  } else if (!c.second || !variant) {
    fast(variant ? ['pallof', 'side_plank', 'plank'] : ['copenhagen', 'side_plank', 'plank'], 2, variant && has('pallof') ? '10 each side, slow' : '15–20 s each side', '1 min', (e) => (e.id === 'copenhagen' ? 'Strong inner thighs help steady your kick. Start with your knee on the bench.' : undefined))
  }
  if (boxing && !c.upperElsewhere && phase !== 'test') {
    const why = `Nothing else in your week trains your ${variant ? 'back' : 'chest'}, so it’s here.`
    const d = { sets: 3, reps: '6–8', rir: 2, rest: '2 min' }
    // One a day, taking turns, so the session stays under an hour or so.
    lift(variant ? ['cable_row', 'db_row', 'chest_row', 'band_row', 'trx_row', 'inverted_row'] : ['db_bench', 'bench', 'machine_press', 'cable_press', 'band_press', 'pushup', 'incline_pushup'], d, why)
  }
  return {
    title, items: c.second ? items : [warmup(WARM), ...items],
    ...(!legsDone ? {} : { note: c.second ? 'The leg lifts and jumps on this day build your kicks too, so this part is short.' : 'Your leg lifts on this day are the heavy part. Do these fast exercises before them, while you’re fresh.' }),
  }
}

// ---------- How long it takes ----------

const seconds = (rest: string) => {
  const m = rest.match(/(\d+)(?:–\d+)? (min|s)/)
  return m ? Number(m[1]) * (m[2] === 'min' ? 60 : 1) : 0
}
/** Minutes for one item, rests included (this app's estimate). */
export function strikeMinutes(x: PlannedExercise): number {
  if (x.interval) {
    const { reps, sets = 1, workSec = 0, restSec, setRestSec = restSec } = x.interval
    return (sets * (reps * workSec + (reps - 1) * restSec) + (sets - 1) * setRestSec) / 60
  }
  const whole = x.hold?.match(/^(\d+) min/)
  if (whole) return Number(whole[1])
  const work = /each/.test(`${x.reps} ${x.hold ?? ''}`) ? 50 : 30
  return (x.sets * (work + (seconds(x.rest) || 60))) / 60
}
