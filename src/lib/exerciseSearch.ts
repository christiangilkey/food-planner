import { EXERCISES, HEAD_INFO, HEADS, kindOf, MUSCLE_LABEL, type Exercise, type ExerciseKind } from '../data/training'

/** Finds exercises the way people type them: any word order, "pull downs" for pulldown, by equipment or by muscle. */

const words = (s: string) => s.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(Boolean)
const KIND_WORDS: Record<ExerciseKind, string> = {
  strength: '', mobility: 'stretch', yoga: 'yoga pose', balance: 'balance', bone: 'bone jump', cardio: 'cardio', power: 'boxing muay thai fight',
}

interface Entry { e: Exercise; name: string[]; nameJoined: string; all: string[]; allJoined: string[] }
const INDEX: Entry[] = EXERCISES.map((e) => {
  const fields = [
    e.name, e.aka ?? '', KIND_WORDS[kindOf(e)], e.family ?? '',
    ...e.gear.flat().map((g) => g.replaceAll('_', ' ')),
    ...e.primary.map((m) => MUSCLE_LABEL[m]),
    ...(HEADS[e.id]?.prime ?? []).map((h) => HEAD_INFO[h].label),
  ]
  return { e, name: words(e.name), nameJoined: words(e.name).join(''), all: fields.flatMap(words), allJoined: fields.map((f) => words(f).join('')) }
})

/** A word as typed, and without a plural ending: "pulldowns", "presses", "flyes". */
const forms = (w: string) => [w, ...(w.length > 3 && w.endsWith('s') ? [w.slice(0, -1)] : []), ...(w.length > 4 && w.endsWith('es') ? [w.slice(0, -2)] : [])]
const starts = (list: string[], w: string) => forms(w).some((f) => list.some((x) => x.startsWith(f)))
/** Longer words may also sit inside a joined name, so "down" finds "pulldown". */
const inside = (joined: string[], w: string) => w.length > 3 && forms(w).some((f) => f.length > 3 && joined.some((x) => x.includes(f)))

/** Every exercise that matches all the words, closest names first. */
export function searchExercises(query: string): Exercise[] {
  const q = words(query)
  if (!q.length) return []
  const joined = q.join('')
  return INDEX
    .map((x) => {
      if (forms(joined).some((f) => x.nameJoined.includes(f))) return { e: x.e, rank: x.nameJoined.startsWith(joined) ? 0 : 1 }
      if (q.every((w) => starts(x.name, w) || inside([x.nameJoined], w))) return { e: x.e, rank: 2 }
      if (q.every((w) => starts(x.all, w) || inside(x.allJoined, w))) return { e: x.e, rank: 3 }
      return null
    })
    .filter((x): x is { e: Exercise; rank: number } => !!x)
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.e)
}
