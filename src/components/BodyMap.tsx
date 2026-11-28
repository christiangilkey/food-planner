import { AB_LINES, BACK, BACK_REST, FIGURE, FRONT, FRONT_REST, HEAD, mirror, outlinePath, shapePaths, smooth, type MuscleShape } from '../data/bodyMap'
import type { Muscle } from '../data/training'
import { MUSCLE_LABEL } from '../lib/muscleLoad'

export type MapTone = 'none' | 'light' | 'mid' | 'high' | 'under' | 'on' | 'watch' | 'over'

const GAP = 14
const OUTLINE = outlinePath()
const paths = (shapes: MuscleShape[]) => shapes.map((s) => ({ muscle: s.muscle, d: shapePaths(s) }))
const FRONT_PATHS = paths(FRONT)
const BACK_PATHS = paths(BACK)
const rest = (list: typeof FRONT_REST) => list.flatMap((p) => [smooth(p), smooth(mirror(p))])
const FRONT_REST_PATHS = rest(FRONT_REST)
const BACK_REST_PATHS = rest(BACK_REST)

function View({ x, shapes, restPaths, tones, front }: {
  x: number; shapes: { muscle: Muscle; d: string[] }[]; restPaths: string[]; tones: Partial<Record<Muscle, MapTone>>; front: boolean
}) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path className="bm-body" d={OUTLINE} />
      <ellipse className="bm-body" cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} />
      {restPaths.map((d, i) => <path key={i} className="bm-rest" d={d} />)}
      {shapes.map((s, i) => (
        <g key={i} className={`bm-m tone-${tones[s.muscle] ?? 'none'}`}>
          <title>{MUSCLE_LABEL[s.muscle]}</title>
          {s.d.map((d, k) => <path key={k} d={d} />)}
        </g>
      ))}
      {front && AB_LINES.flatMap(([a, b], i) => [
        <line key={`l${i}`} className="bm-ab" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />,
        <line key={`r${i}`} className="bm-ab" x1={2 * FIGURE.cx - a[0]} y1={a[1]} x2={2 * FIGURE.cx - b[0]} y2={b[1]} />,
      ])}
      <text className="bm-cap" x={FIGURE.cx} y={FIGURE.h + 9}>{front ? 'FRONT' : 'BACK'}</text>
    </g>
  )
}

/**
 * Front and back of a body with each tracked muscle coloured: grey when unused, deeper green the
 * more it works, amber to keep an eye on, red when it's overworked. Untracked parts stay quiet.
 */
export function BodyMap({ tones, label, className = '' }: { tones: Partial<Record<Muscle, MapTone>>; label: string; className?: string }) {
  return (
    <svg className={`body-map ${className}`} viewBox={`0 -2 ${FIGURE.w * 2 + GAP} ${FIGURE.h + 14}`} role="img" aria-label={label}>
      <View x={0} shapes={FRONT_PATHS} restPaths={FRONT_REST_PATHS} tones={tones} front />
      <View x={FIGURE.w + GAP} shapes={BACK_PATHS} restPaths={BACK_REST_PATHS} tones={tones} front={false} />
    </svg>
  )
}

const LEGENDS: Record<'day' | 'week', { tone: MapTone; label: string }[]> = {
  day: [
    { tone: 'none', label: 'Not used' }, { tone: 'light', label: 'Light' }, { tone: 'mid', label: 'Moderate' },
    { tone: 'high', label: 'Hard' }, { tone: 'watch', label: 'Watch' }, { tone: 'over', label: 'Overworked' },
  ],
  week: [
    { tone: 'none', label: 'Not trained' }, { tone: 'under', label: 'Below target' }, { tone: 'on', label: 'On target' },
    { tone: 'watch', label: 'Watch' }, { tone: 'over', label: 'Overworked' },
  ],
}

export function MapLegend({ kind }: { kind: 'day' | 'week' }) {
  return (
    <ul className="map-legend" aria-label="Colour key">
      {LEGENDS[kind].map((l) => <li key={l.tone}><span className={`map-swatch tone-${l.tone}`} aria-hidden /> {l.label}</li>)}
    </ul>
  )
}

/** A spoken summary of the colours, for screen readers. */
export function mapSummary(tones: Partial<Record<Muscle, MapTone>>, words: Partial<Record<MapTone, string>>): string {
  const groups = new Map<string, string[]>()
  for (const [m, t] of Object.entries(tones) as [Muscle, MapTone][]) {
    const w = words[t]
    if (!w) continue
    groups.set(w, [...(groups.get(w) ?? []), MUSCLE_LABEL[m].toLowerCase()])
  }
  return [...groups].map(([w, ms]) => `${w}: ${ms.join(', ')}`).join('. ') || 'No muscles worked'
}
