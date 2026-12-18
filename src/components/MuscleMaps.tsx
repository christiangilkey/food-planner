import { useMemo, useState } from 'react'
import type { Exercise, Muscle } from '../data/training'
import { analyzeWeek, CLAIMS, MUSCLE_LABEL, withSwap, type LoadContext, type StrainFlag, type WeekMuscle } from '../lib/muscleLoad'
import type { Program } from '../lib/training'
import { BodyMap, MapLegend, mapSummary, type MapTone } from './BodyMap'
import { Icon } from './Icon'
import { Why } from './ui'

/** The "Details" link under a body map: the map stays visible, the explanation opens on tap. */
function DetailsToggle({ open, onToggle, summary }: { open: boolean; onToggle: () => void; summary: string }) {
  return (
    <button type="button" className="link small map-details-toggle" aria-expanded={open} onClick={onToggle}>
      <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} /> {summary}
    </button>
  )
}

const fmt = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1))

const WEEK_WORDS: Partial<Record<MapTone, string>> = { none: 'Not trained', under: 'Below target', on: 'On target', watch: 'Worth watching', over: 'Overworked' }

/** The whole week by muscle: untrained, below target, on target or overworked. */
export function WeekMap({ week, notes = [] }: { week: WeekMuscle[]; notes?: string[] }) {
  const [details, setDetails] = useState(false)
  const tones = Object.fromEntries(week.map((w) => [w.muscle, w.tone])) as Record<Muscle, MapTone>
  const under = week.filter((w) => w.tone === 'under' || w.tone === 'none')
  const strained = week.filter((w) => w.tone === 'watch' || w.tone === 'over')
  return (
    <div className="day-map week-map">
      <h4>The week by muscle</h4>
      <BodyMap tones={tones} label={`The week by muscle. ${mapSummary(tones, WEEK_WORDS)}`} />
      <MapLegend kind="week" />
      <DetailsToggle open={details} onToggle={() => setDetails(!details)}
        summary={[
          strained.length ? `${strained.length} worth watching` : '',
          under.length ? `${under.length} below target` : '',
          notes.length ? `${notes.length} note${notes.length > 1 ? 's' : ''}` : '',
        ].filter(Boolean).join(' · ') || 'Every muscle on target'} />
      {details && strained.length > 0 && (
        <ul className="strain-list">
          {strained.map((w) => (
            <li key={w.muscle} className={`strain-item level-${w.tone}`}>
              <strong className="small">{MUSCLE_LABEL[w.muscle]} · {fmt(w.sets)} of {w.target} weekly sets, {w.days} day{w.days === 1 ? '' : 's'}</strong>
              {w.flags.map((f) => <span key={f.text} className="small">{f.text.replace(`${MUSCLE_LABEL[w.muscle]}: `, '')}</span>)}
              <span className="small"><Why claims={w.flags.map((f) => f.claim).filter((c, i, a) => a.indexOf(c) === i)} /></span>
            </li>
          ))}
        </ul>
      )}
      {details && under.length > 0 && (
        <p className="muted small">
          Below target: {under.map((w) => `${MUSCLE_LABEL[w.muscle].toLowerCase()} ${fmt(w.sets)} of ${w.target}`).join(', ')} sets a week. <Why claims={[CLAIMS.weekly]} />
        </p>
      )}
      {details && notes.map((n) => <p key={n} className="muted small">{n}</p>)}
      {details && !strained.length && !under.length && <p className="small good-text with-icon"><Icon name="check" size={16} /> Every muscle is on target and nothing is overworked.</p>}
    </div>
  )
}

/**
 * What a swap would do to the body: how many sets each muscle
 * gains or loses (that day and over the week), and which warnings it adds or clears.
 */
export function SwapImpact({ program, ctx, fromId, to, weekday }: { program: Program; ctx: LoadContext; fromId: string; to: Exercise; weekday?: number }) {
  const { before, after, swapped } = useMemo(() => {
    const swapped = withSwap(program, fromId, to)
    return { before: analyzeWeek(program, ctx), after: analyzeWeek(swapped, ctx), swapped }
  }, [program, ctx, fromId, to])
  const wd = weekday ?? program.sessions.find((s) => s.exercises.some((x) => x.exercise.id === fromId))?.weekday
  const a = wd !== undefined ? before.get(wd) : undefined
  const b = wd !== undefined ? after.get(wd) : undefined
  if (!a || !b) return null
  const changes = Object.values(b.muscles)
    .map((m) => ({ m: m.muscle, day: m.sets - a.muscles[m.muscle].sets, week: (swapped.weekly[m.muscle]?.sets ?? 0) - (program.weekly[m.muscle]?.sets ?? 0) }))
    .filter((c) => Math.abs(c.day) > 0.01 || Math.abs(c.week) > 0.01)
  const key = (f: StrainFlag) => `${f.muscle}:${f.kind}:${f.level}`
  const was = new Set(Object.values(a.muscles).flatMap((m) => m.flags.map(key)))
  const now = new Set(Object.values(b.muscles).flatMap((m) => m.flags.map(key)))
  const added = Object.values(b.muscles).flatMap((m) => m.flags).filter((f) => !was.has(key(f)))
  const cleared = Object.values(a.muscles).flatMap((m) => m.flags).filter((f) => !now.has(key(f)))
  const sign = (n: number) => `${n > 0 ? '+' : '−'}${fmt(Math.abs(n))}`
  return (
    <div className="swap-impact">
      {changes.length > 0
        ? (
          <ul className="swap-deltas small">
            {changes.map((c) => (
              <li key={c.m} className={c.day > 0 || c.week > 0 ? 'up' : 'down'}>
                {MUSCLE_LABEL[c.m]} {[
                  Math.abs(c.day) > 0.01 ? `${sign(c.day)} sets that day` : '',
                  Math.abs(c.week - c.day) > 0.01 ? `${sign(c.week)} a week` : '',
                ].filter(Boolean).join(', ')}
              </li>
            ))}
          </ul>
        )
        : <p className="small muted">Works the same muscles with the same sets.</p>}
      {added.map((f) => <p key={`n${f.text}`} className={`small ${f.level === 'over' ? 'bad-text' : 'warn-text'} with-icon`}><Icon name="alert" size={14} /> New: {f.text}</p>)}
      {cleared.map((f) => <p key={`c${f.text}`} className="small good-text with-icon"><Icon name="check" size={14} /> Clears: {f.text}</p>)}
    </div>
  )
}
