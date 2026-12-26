import { useMemo, useState } from 'react'
import {
  ART_LABEL, phaseOf, STRIKE_ARTS, STRIKE_CLAIMS, STRIKE_CLAIMS_FOR, STRIKE_CONVENTION, STRIKE_LIMITS, STRIKE_PHASES, STRIKE_SAFETY, STRIKE_WEEKS, strikeType,
} from '../data/striking'
import { EQUIPMENT_BY_ID, type EquipmentId, type StrikeArt } from '../data/training'
import { DAYS } from '../lib/plan-utils'
import { defaultType, monday, strikeWeek } from '../lib/striking'
import { programFor } from '../lib/customProgram'
import { activePlace, placesOf, strikeCaution, weekLayout, type Block, type Program } from '../lib/training'
import { strikeArtsIn, strikePlan, withoutStrikes, type StrikeGoal } from '../lib/weekPlan'
import type { FitnessSettings, Profile, StrikeType } from '../types'
import { Icon } from './Icon'
import { Sourced, Why } from './ui'

const GOALS: { id: StrikeGoal; label: string; claims: (keyof typeof STRIKE_CLAIMS)[] }[] = [
  { id: 'punch', label: 'Punches', claims: ['punch', 'legs', 'bursts', 'slowing', 'trunk'] },
  { id: 'kick', label: 'Kicks', claims: ['jumps', 'kick', 'bands', 'hips', 'trunk'] },
  { id: 'both', label: 'Both', claims: ['punch', 'legs', 'bursts', 'jumps', 'kick', 'bands', 'hips', 'trunk'] },
]
const GEAR: EquipmentId[] = ['heavy_bag', 'medicine_ball', 'bands', 'landmine']

/** Under a boxing or Muay Thai part: how to fit it in, and the studies behind it. */
export function StrikeNote({ strike }: { strike: NonNullable<Block['strike']> }) {
  return (
    <p className="muted small">
      {strike.note ?? `${strikeType(strike.art, strike.type).detail}.`}{' '}
      <Why claims={STRIKE_CLAIMS_FOR[strike.art][strike.type]} convention={`${STRIKE_LIMITS} ${STRIKE_CONVENTION}`} />
    </p>
  )
}

/** The 8-week boxing and Muay Thai plan: pick a goal, see where it lands in the week, and follow the weeks. */
export function StrikePanel({ f, p, program, setFit }: { f: FitnessSettings; p: Profile; program: Program; setFit: (patch: Partial<FitnessSettings>) => void }) {
  const week = weekLayout(f)
  const arts = strikeArtsIn(week)
  const active = arts.length > 0
  const [picked, setGoal] = useState<StrikeGoal | null>(null)
  const goal = picked ?? (arts.length === 2 ? 'both' : arts[0] === 'muaythai' ? 'kick' : 'punch')
  const plan = useMemo(() => strikePlan(f, program, goal), [f, program, goal])
  const at = strikeWeek(f.striking?.start)
  const phase = phaseOf(at.week)
  const here = activePlace(f)

  const turns: Partial<Record<StrikeArt, number>> = {}
  /** What each day holds now, by art and type. */
  const now = week.map((d, i) => STRIKE_ARTS.filter((a) => d.includes(a)).map((art): { art: StrikeArt; type: StrikeType } => {
    const turn = (turns[art] = (turns[art] ?? -1) + 1)
    return { art, type: f.strikeType?.[String(i)]?.[art] ?? defaultType(turn) }
  }))
  const next = plan.week.map((_, i) => (plan.strikeType[String(i)] ? plan.arts.map((art) => ({ art, type: plan.strikeType[String(i)][art]! })) : []))
  const same = JSON.stringify(now) === JSON.stringify(next)
  const shown = active && same ? now : next
  /** Each whole day as it would be, lifting included. */
  const sessions = useMemo(() => {
    const p2 = same ? program : programFor({ ...f, layout: 'custom', week: plan.week, strikeType: plan.strikeType }, p)
    return new Map(p2.sessions.map((s) => [s.weekday, s]))
  }, [f, p, plan, program, same])
  const long = shown.some((d, i) => d.length > 0 && (sessions.get(i)?.minutes ?? 0) > 75)

  const use = () => {
    setFit({ layout: 'custom', week: plan.week, strikeType: plan.strikeType, striking: { start: f.striking?.start ?? monday() } })
    setGoal(null)
  }
  const stop = () => setFit({ layout: 'custom', week: withoutStrikes(week), strikeType: {}, striking: undefined })
  const shift = (by: number) => setFit({ striking: { start: monday(new Date(), -(at.week - 1 + by)) } })
  const toggleGear = (id: EquipmentId) =>
    setFit({ place: here.id, places: placesOf(f).map((x) => (x.id !== here.id ? x : { ...x, equipment: x.equipment.includes(id) ? x.equipment.filter((y) => y !== id) : [...x.equipment, id] })) })
  const caution = strikeCaution(f, p)

  return (
    <div className="stack tight">
      <p>An 8-week plan for harder punches and kicks: two power days and one lighter speed day, added to the week you already have.</p>
      {caution && <p className="small warn-text">{caution} Your sessions are set up that way.</p>}

      {active && (
        <section className="strike-now" aria-label="Where you are in the plan">
          <div className="row-between">
            <span><strong>Week {at.week} of {STRIKE_WEEKS}</strong>{at.round > 1 && <span className="muted small"> · round {at.round}</span>}</span>
            <span className="stepper">
              <button type="button" className="secondary small icon-only" aria-label="Previous week" disabled={at.week <= 1} onClick={() => shift(-1)}><Icon name="minus" size={14} /></button>
              <button type="button" className="secondary small icon-only" aria-label="Next week" disabled={at.week >= STRIKE_WEEKS} onClick={() => shift(1)}><Icon name="plus" size={14} /></button>
            </span>
          </div>
          <ol className="strike-phases">
            {STRIKE_PHASES.map((x) => (
              <li key={x.id} className={x.id === phase.id ? 'on' : ''} aria-current={x.id === phase.id ? 'step' : undefined}>
                <strong className="small">{x.label}</strong>
                <span className="muted small">{x.from === x.to ? `Week ${x.from}` : `Weeks ${x.from}–${x.to}`}</span>
              </li>
            ))}
          </ol>
          <p className="small">{phase.detail} <span className="muted">It moves on by itself each Monday.</span></p>
        </section>
      )}

      <h3>What do you want to make stronger?</h3>
      <div className="segmented" role="group" aria-label="Punches, kicks or both">
        {GOALS.map((g) => <button key={g.id} type="button" className={goal === g.id ? 'on' : ''} aria-pressed={goal === g.id} onClick={() => setGoal(g.id)}>{g.label}</button>)}
      </div>

      <h3>What do you have at {here.name}?</h3>
      <div className="trigger-list">
        {GEAR.map((id) => {
          const on = here.equipment.includes(id)
          return (
            <button key={id} type="button" className={`toggle-chip ${on ? 'on' : ''}`} aria-pressed={on} title={EQUIPMENT_BY_ID[id].detail} onClick={() => toggleGear(id)}>
              {on && <Icon name="check" size={14} />} {EQUIPMENT_BY_ID[id].label}
            </button>
          )
        })}
      </div>
      <p className="muted small">None of these? You’ll punch and kick the air instead, which still trains speed.</p>

      <h3>{active && same ? 'In your week' : active ? 'Suggested days' : 'Where it fits your week'}</h3>
      <ul className="strike-days">
        {shown.map((day, i) => day.length > 0 && (
          <li key={i}><strong>{DAYS[i]}</strong><span>{day.map((x) => strikeType(x.art, x.type).label).join(' and ')}<br /><span className="muted small">about {sessions.get(i)?.minutes} min{sessions.get(i)?.exercises.length ? ' with your lifting' : ''}</span></span></li>
        ))}
      </ul>
      {long && <p className="small">{goal === 'both' ? 'Those are long days. Pick Punches or Kicks for 8 weeks, then switch, to keep them shorter.' : 'To shorten a long day, remove a lift or two from it.'}</p>}
      <p className="muted small">
        {active && same ? (f.customProgram ? 'These days sit next to your program.' : 'Tap a day at the top of the Train tab to change it.') : 'Power days are at least 48 hours apart, on days when your legs should be fresh.'}{' '}
        <Why sources={['dunn_fatigue']} convention="Which days it picks is this app’s choice, based on your lifting days." />
      </p>
      {!(active && same) && <button type="button" className="primary" onClick={use}>{active ? 'Use these days' : 'Add to my week'}</button>}
      {active && <button type="button" className="ghost danger small" onClick={stop}>Take {arts.map((a) => ART_LABEL[a]).join(' and ')} out of my week</button>}

      <h3>See if it’s working</h3>
      <p className="small">In week 1, note your best broad jump{here.equipment.includes('medicine_ball') ? ' and your longest medicine-ball punch throw' : ''}, then test again in week 8. Your phone can’t measure how hard you hit, but strong, fast legs go with harder punches.</p>

      <h3>What the research says</h3>
      {GOALS.find((g) => g.id === goal)!.claims.map((k) => (
        <div key={k} className="claim"><span className="small">{STRIKE_CLAIMS[k].text}</span> <Sourced evidence={STRIKE_CLAIMS[k].evidence} ids={STRIKE_CLAIMS[k].sources} /></div>
      ))}
      <p className="muted small">{STRIKE_LIMITS} {STRIKE_CONVENTION}</p>

      <h3>Stay safe</h3>
      {STRIKE_SAFETY.map((x) => <p key={x.text} className="small">{x.text} <Why sources={x.sources} label="Source" /></p>)}
    </div>
  )
}
