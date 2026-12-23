import { EXTRA_DAYS, isLiftDay, LIFT_DAYS, MUSCLE_DAYS, MUSCLE_HEADS, MUSCLE_LABEL, type HeadId, type DayPart, type LiftDay, type Muscle, type MuscleDay } from '../data/training'
import type { CardioType, LiftFocus, MuscleFocus } from '../types'
import { DAY_MUSCLES, dayMuscles } from './training'

/** What a day holds, and how tapping a choice changes it. */

const ORDER: DayPart[] = [...LIFT_DAYS, ...EXTRA_DAYS].map((x) => x.id)
/** A day's choices in the order they're listed, without repeats. */
export const sorted = (day: DayPart[]) => [...new Set(day)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))

export const isMuscleDay = (x: DayPart): x is MuscleDay => MUSCLE_DAYS.some((m) => m.id === x)
/** Upper, lower, push and the like: anything that covers several muscles. */
export const isCategory = (x: DayPart): x is Exclude<LiftDay, MuscleDay> => isLiftDay(x) && !isMuscleDay(x)
const muscleOf = (x: MuscleDay): Muscle => DAY_MUSCLES[x][0]

/** The category on this day that already includes a muscle, if any. */
export const coveredBy = (day: DayPart[], muscle: MuscleDay) =>
  day.find((x) => isCategory(x) && DAY_MUSCLES[x].includes(muscleOf(muscle)))

/**
 * One day with a choice switched on or off. A category takes in the muscles it covers; taking one
 * muscle out of a category leaves its other muscles. Full body replaces every other lifting choice.
 */
export function togglePart(day: DayPart[], part: DayPart): DayPart[] {
  if (day.includes(part)) return day.filter((x) => x !== part)
  if (isMuscleDay(part)) {
    if (!coveredBy(day, part)) return sorted([...day, part])
    const opened = day.flatMap((x): DayPart[] =>
      isCategory(x) && DAY_MUSCLES[x].includes(muscleOf(part))
        ? MUSCLE_DAYS.filter((m) => DAY_MUSCLES[x].includes(muscleOf(m.id))).map((m) => m.id)
        : [x])
    return sorted(opened.filter((x) => x !== part))
  }
  if (isCategory(part)) {
    const kept = day.filter((x) => part === 'full' ? !isLiftDay(x) : (x !== 'full' || part === 'core') && !(isMuscleDay(x) && DAY_MUSCLES[part].includes(muscleOf(x))))
    return sorted([...kept, part])
  }
  return sorted([...day, part])
}

/** Swaps everything in a group (stretch and yoga, or cardio and HIIT) for one of them, or for nothing. */
export const setGroup = (day: DayPart[], group: DayPart[], part: DayPart | null): DayPart[] =>
  sorted([...day.filter((x) => !group.includes(x)), ...(part ? [part] : [])])

/** Every muscle a day trains, with the parts of it that can be picked. Abs and obliques split the core. */
export function tunable(day: DayPart[]): { muscle: Muscle; label: string; heads: HeadId[] }[] {
  const lifts = day.filter(isLiftDay)
  const has = (x: DayPart) => day.includes(x)
  const whole = lifts.some((x) => isCategory(x) && DAY_MUSCLES[x].includes('abs')) || (has('abs') && has('obliques'))
  return dayMuscles(lifts).map((m) => {
    if (m !== 'abs' || whole) return { muscle: m, label: m === 'abs' ? 'Core' : MUSCLE_LABEL[m], heads: MUSCLE_HEADS[m] }
    return has('obliques') ? { muscle: m, label: 'Obliques', heads: [] } : { muscle: m, label: 'Abs', heads: MUSCLE_HEADS.abs.filter((h) => h !== 'obliques') }
  })
}

/** Saves one day's fine-tuning, leaving out anything that is back to normal. */
export function withFocus(all: Record<string, LiftFocus> | undefined, weekday: number, next: LiftFocus): Record<string, LiftFocus> {
  const muscles = Object.fromEntries(Object.entries(next.muscles ?? {}).flatMap(([m, x]) => {
    const clean: MuscleFocus = { ...(x?.heads?.length ? { heads: x.heads } : {}), ...(x?.fiber ? { fiber: x.fiber } : {}) }
    return Object.keys(clean).length ? [[m, clean]] : []
  })) as LiftFocus['muscles'] & object
  const day: LiftFocus = { ...(next.fiber && next.fiber !== 'mixed' ? { fiber: next.fiber } : {}), ...(Object.keys(muscles).length ? { muscles } : {}) }
  const rest = Object.fromEntries(Object.entries(all ?? {}).filter(([k]) => k !== String(weekday)))
  return Object.keys(day).length ? { ...rest, [String(weekday)]: day } : rest
}

/** Chosen cardio types follow their session when a suggested week moves it to another day. */
export function moveCardioTypes(from: DayPart[][], to: DayPart[][], types: Record<string, CardioType> | undefined): Record<string, CardioType> {
  const out: Record<string, CardioType> = {}
  const left: CardioType[] = []
  from.forEach((d, i) => {
    const t = types?.[String(i)]
    if (!t || !d.includes('cardio')) return
    if (to[i].includes('cardio')) out[String(i)] = t
    else left.push(t)
  })
  to.forEach((d, i) => {
    if (d.includes('cardio') && !from[i].includes('cardio') && left.length) out[String(i)] = left.shift()!
  })
  return out
}
