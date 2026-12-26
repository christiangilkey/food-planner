import { useMemo, useState, type ReactNode } from 'react'
import {
  EXTRA_DAYS, FIBER_STYLES, HEAD_INFO, HEADS, MUSCLE_DAYS, SPLIT_DAYS, TARGET_CLAIMS,
  type DayPart, type HeadId, type LiftDay, type Muscle, type MuscleDay, type StrikeArt,
} from '../data/training'
import { coveredBy, isCategory, isMuscleDay, setGroup, togglePart, tunable, withFocus } from '../lib/dayParts'
import { ART_LABEL, STRIKE_ARTS, STRIKE_TYPES, strikeType } from '../data/striking'
import { CARDIO_TYPES, runOf } from '../lib/running'
import { defaultType, monday } from '../lib/striking'
import { usableExercises } from '../lib/training'
import type { PartHint } from '../lib/weekPlan'
import type { CardioType, FiberStyle, FitnessSettings, LiftFocus, MuscleFocus, Profile, StrikeType } from '../types'
import { Icon } from './Icon'
import { Why } from './ui'

const STRETCHES: DayPart[] = ['stretch', 'yoga']
const CARDIO: DayPart[] = ['cardio', 'hiit']
const detailOf = (id: DayPart) => EXTRA_DAYS.find((x) => x.id === id)?.detail

type Way = 'muscles' | 'area' | 'movement'
const WAYS: { id: Way; label: string; detail: string }[] = [
  { id: 'area', label: 'Body area', detail: 'The simplest: upper, lower or full body.' },
  { id: 'movement', label: 'Movement', detail: 'Muscles that work together: pushing, pulling or legs.' },
  { id: 'muscles', label: 'Muscles', detail: 'Pick each muscle yourself. Tap a ticked one to take it out.' },
]
const BY_WAY: Record<Exclude<Way, 'muscles'>, LiftDay[]> = { area: ['full', 'upper', 'lower', 'core'], movement: ['push', 'pull', 'legs', 'core'] }
const BODY: { title: string; ids: MuscleDay[] }[] = [
  { title: 'Upper body', ids: ['chest', 'back', 'shoulders', 'biceps', 'triceps'] },
  { title: 'Core', ids: ['abs', 'obliques'] },
  { title: 'Legs', ids: ['quads', 'hamstrings', 'glutes', 'calves'] },
]
/** The way of picking that fits what the day already holds. */
const wayOf = (day: DayPart[]): Way =>
  day.some(isMuscleDay) ? 'muscles' : day.some((x) => x === 'push' || x === 'pull' || x === 'legs') ? 'movement' : 'area'

interface ChipOptions { title?: string; hint?: PartHint; included?: boolean; disabled?: boolean }
const chip = (id: string, label: string, on: boolean, onClick: () => void, o: ChipOptions = {}) => (
  <button key={id} type="button" className={`toggle-chip small ${on ? 'on' : ''} ${o.included ? 'included' : ''}`} aria-pressed={on || !!o.included} disabled={o.disabled}
    title={[o.title, o.hint?.text].filter(Boolean).join('. ') || undefined} aria-label={o.hint ? `${label}: ${o.hint.text}` : undefined} onClick={onClick}>
    {(on || o.included) && <Icon name="check" size={13} />} {label}
    {o.hint && <span className="strain-dot level-watch" aria-hidden="true" />}
  </button>
)

const STYLE_LABEL = Object.fromEntries(FIBER_STYLES.map((x) => [x.id, x.label])) as Record<FiberStyle, string>

/** Optional detail for a lifting day: which part of each muscle, and heavy or light work. */
function FineTune({ f, p, day, weekday, onSave }: { f: FitnessSettings; p: Profile; day: DayPart[]; weekday: number; onSave: (all: Record<string, LiftFocus>) => void }) {
  const [open, setOpen] = useState(false)
  const [row, setRow] = useState<Muscle | null>(null)
  const focus = f.liftFocus?.[String(weekday)] ?? {}
  const rows = tunable(day)
  const possible = useMemo(() => new Set(usableExercises(f, p).flatMap((e) => HEADS[e.id]?.prime ?? [])), [f, p])
  const save = (next: LiftFocus) => onSave(withFocus(f.liftFocus, weekday, next))
  const tune = (m: Muscle, patch: MuscleFocus) => save({ ...focus, muscles: { ...focus.muscles, [m]: { ...focus.muscles?.[m], ...patch } } })
  const partsOf = (m: Muscle, heads: HeadId[]) => (focus.muscles?.[m]?.heads ?? []).filter((h) => heads.includes(h))
  const changed = rows.filter((r) => partsOf(r.muscle, r.heads).length || focus.muscles?.[r.muscle]?.fiber).length
  const summary = [focus.fiber && STYLE_LABEL[focus.fiber], changed && `${changed} muscle${changed > 1 ? 's' : ''} set`].filter(Boolean).join(', ')
  const dayStyle = focus.fiber ?? 'mixed'

  return (
    <div className="fine-tune">
      <button type="button" className="fine-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><strong>Fine-tune</strong> <span className="muted">· optional</span></span>
        <span className="muted">{summary || 'Parts and twitch type'} <span aria-hidden="true">{open ? '−' : '+'}</span></span>
      </button>
      {open && (
        <div className="day-menu">
          <p className="small"><strong>Training style for the day</strong></p>
          <div className="trigger-list">
            {FIBER_STYLES.map((x) => chip(x.id, x.label, dayStyle === x.id, () => save({ ...focus, fiber: x.id }), { title: x.detail }))}
          </div>
          <p className="muted small">{FIBER_STYLES.find((x) => x.id === dayStyle)!.detail}. <Why claims={[TARGET_CLAIMS.fiber]} convention={TARGET_CLAIMS.fiber.convention} /></p>
          <p className="small"><strong>Each muscle</strong> <span className="muted">· tap one to pick its parts</span></p>
          <ul className="fine-list">
            {rows.map(({ muscle: m, label, heads }) => {
              const parts = partsOf(m, heads)
              const own = focus.muscles?.[m]?.fiber
              const is = row === m
              return (
                <li key={m}>
                  <button type="button" className="fine-row" aria-expanded={is} onClick={() => setRow(is ? null : m)}>
                    <span>{label}</span>
                    <span className={parts.length || own ? 'fine-set' : 'muted'}>
                      {parts.length ? parts.map((h) => HEAD_INFO[h].label).join(', ') : heads.length ? 'All of it' : 'Same as the day'}{own ? ` · ${STYLE_LABEL[own]}` : ''} <span aria-hidden="true">{is ? '−' : '+'}</span>
                    </span>
                  </button>
                  {is && (
                    <div className="day-menu">
                      {heads.length > 0 && (
                        <>
                          <p className="muted small">Which part?</p>
                          <div className="trigger-list">
                            {chip('all', 'All of it', !parts.length, () => tune(m, { heads: [] }))}
                            {heads.map((h) => chip(h, HEAD_INFO[h].label, parts.includes(h),
                              () => tune(m, { heads: parts.includes(h) ? parts.filter((x) => x !== h) : [...parts, h] }),
                              { title: possible.has(h) ? HEAD_INFO[h].area : 'No exercise for this fits your equipment and limitations', disabled: !possible.has(h) && !parts.includes(h) }))}
                          </div>
                          {parts.map((h) => <p key={h} className="muted small"><strong>{HEAD_INFO[h].label}</strong> ({HEAD_INFO[h].area}): {HEAD_INFO[h].note}</p>)}
                          {parts.length > 3 && <p className="muted small">Up to three parts are trained in one session. The rest take turns on your other days for this muscle.</p>}
                        </>
                      )}
                      <p className="muted small">Training style for {label.toLowerCase()}</p>
                      <div className="trigger-list">
                        {chip('day', 'Same as the day', !own, () => tune(m, { fiber: undefined }))}
                        {FIBER_STYLES.filter((x) => x.id !== dayStyle || own === x.id).map((x) => chip(x.id, x.label, own === x.id, () => tune(m, { fiber: x.id }), { title: x.detail }))}
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <Why claims={[TARGET_CLAIMS.heads]} convention={TARGET_CLAIMS.heads.convention} />
        </div>
      )}
    </div>
  )
}

/**
 * Everything a day can hold. Lifting starts with how to pick (body area, movement or single
 * muscles); finer choices stay folded away until they're wanted.
 */
export function DayChoices({ f, p, setFit, week, weekday, hints, stretchMenu }: {
  f: FitnessSettings
  p: Profile
  /** Saves the new week, and with it any setting that belongs to the day. */
  setFit: (patch: Partial<FitnessSettings> & { week: DayPart[][] }) => void
  week: DayPart[][]
  weekday: number
  hints?: Map<DayPart, PartHint>
  /** Shown under the stretching choice while it is on. */
  stretchMenu?: ReactNode
}) {
  const day = week[weekday]
  const [picked, setPicked] = useState<Way | null>(null)
  const way = picked ?? wayOf(day)
  const withDay = (next: DayPart[]) => week.map((x, i) => (i === weekday ? next : x))
  const save = (next: DayPart[]) => setFit({ week: withDay(next) })
  const stretching = day.some((x) => STRETCHES.includes(x))
  const cardio = day.some((x) => CARDIO.includes(x))
  const key = String(weekday)
  const type = f.cardioType?.[key]
  const newRunner = runOf(f.run, f.experience).level === 'new'
  const trained = tunable(day)
  // Categories picked another way still count, so say so instead of hiding them.
  const elsewhere = way === 'muscles' ? [] : day.filter((x) => isMuscleDay(x) || (isCategory(x) && !BY_WAY[way].includes(x)))

  const section = (title: string, body: ReactNode) => (
    <div className="day-section" role="group" aria-label={title}>
      <p className="small day-section-title">{title}</p>
      {body}
    </div>
  )
  const setCardio = (next: CardioType | null) => {
    const rest = Object.fromEntries(Object.entries(f.cardioType ?? {}).filter(([k]) => k !== key))
    setFit({ week: withDay(setGroup(day, CARDIO, 'cardio')), cardioType: next ? { ...rest, [key]: next } : rest })
  }
  const strikeOf = (art: StrikeArt): StrikeType =>
    f.strikeType?.[key]?.[art] ?? defaultType(week.slice(0, weekday).filter((d) => d.includes(art)).length)
  /** Turns boxing or Muay Thai on with a type, or off. The first one starts the 8-week plan. */
  const setStrike = (art: StrikeArt, type: StrikeType | null) => {
    const { [art]: _, ...others } = f.strikeType?.[key] ?? {}
    const rest = Object.fromEntries(Object.entries(f.strikeType ?? {}).filter(([k]) => k !== key))
    const mine = type ? { ...others, [art]: type } : others
    const next = type ? (day.includes(art) ? day : togglePart(day, art)) : day.filter((x) => x !== art)
    setFit({ week: withDay(next), strikeType: Object.keys(mine).length ? { ...rest, [key]: mine } : rest, ...(f.striking?.start ? {} : { striking: { start: monday() } }) })
  }
  const muscleChip = (id: MuscleDay) => {
    const x = MUSCLE_DAYS.find((m) => m.id === id)!
    const included = !day.includes(id) && !!coveredBy(day, id)
    return chip(id, x.label, day.includes(id), () => save(togglePart(day, id)), { title: x.detail, hint: included ? undefined : hints?.get(id), included })
  }

  return (
    <>
      <div className="trigger-list">
        {chip('rest', 'Rest day', !day.length, () => setFit({ week: withDay([]), liftFocus: withFocus(f.liftFocus, weekday, {}), strikeType: Object.fromEntries(Object.entries(f.strikeType ?? {}).filter(([k]) => k !== key)) }))}
      </div>
      {section('Lifting', <>
        <div className="day-ways" role="group" aria-label="How to pick">
          {WAYS.map((w) => <button key={w.id} type="button" className={way === w.id ? 'on' : ''} aria-pressed={way === w.id} onClick={() => setPicked(w.id)}>{w.label}</button>)}
        </div>
        <p className="muted small">{WAYS.find((w) => w.id === way)!.detail}</p>
        {way === 'muscles'
          ? BODY.map((b) => (
            <div key={b.title} className="day-body" role="group" aria-label={b.title}>
              <span className="muted small">{b.title}</span>
              <div className="trigger-list">{b.ids.map(muscleChip)}</div>
            </div>
          ))
          : (
            <div className="trigger-list">
              {BY_WAY[way].map((id) => {
                const x = SPLIT_DAYS.find((s) => s.id === id)!
                return chip(id, x.label, day.includes(id), () => save(togglePart(day, id)), { title: x.detail, hint: hints?.get(id) })
              })}
              {elsewhere.map((id) => chip(id, [...SPLIT_DAYS, ...MUSCLE_DAYS].find((x) => x.id === id)!.label, true, () => save(togglePart(day, id))))}
            </div>
          )}
        {trained.length > 0 && (
          <>
            {way !== 'muscles' && <p className="small"><span className="muted">Trains</span> {trained.map((x) => x.label.toLowerCase()).join(', ')}</p>}
            <FineTune f={f} p={p} day={day} weekday={weekday} onSave={(liftFocus) => setFit({ week, liftFocus })} />
          </>
        )}
      </>)}
      {section('Stretching, yoga and balance', <>
        <div className="trigger-list">
          {chip('stretching', 'Stretching or yoga', stretching, () => save(setGroup(day, STRETCHES, stretching ? null : 'stretch')))}
          {chip('balance', 'Balance', day.includes('balance'), () => save(togglePart(day, 'balance')), { title: detailOf('balance') })}
        </div>
        {stretching && (
          <div className="day-menu">
            <p className="muted small">Style</p>
            <div className="trigger-list">
              {chip('stretch', 'Stretches', day.includes('stretch'), () => save(setGroup(day, STRETCHES, 'stretch')), { title: 'Holds for the areas you pick, with a yoga pose where it fits best' })}
              {chip('yoga', 'Yoga flow', day.includes('yoga'), () => save(setGroup(day, STRETCHES, 'yoga')), { title: 'Poses in sequence, with one for balance' })}
            </div>
            {stretchMenu}
          </div>
        )}
      </>)}
      {section('Cardio', <>
        <div className="trigger-list">
          {chip('cardio', 'Cardio', cardio, () => save(setGroup(day, CARDIO, cardio ? null : 'cardio')), { title: detailOf('cardio') })}
        </div>
        {cardio && (
          <div className="day-menu">
            <p className="small"><strong>What type of cardio?</strong></p>
            <div className="trigger-list">
              {chip('mix', 'Mix it up', day.includes('cardio') && !type, () => setCardio(null), { title: 'Changes from session to session, to suit your running level' })}
              {chip('hiit', 'HIIT', day.includes('hiit'), () => save(setGroup(day, CARDIO, 'hiit')), { title: detailOf('hiit'), hint: day.includes('hiit') ? undefined : hints?.get('hiit') })}
              {CARDIO_TYPES.filter((x) => !(newRunner && x.trainedOnly)).map((x) =>
                chip(x.id, newRunner && x.id === 'easy' ? 'Run-walk' : x.label, day.includes('cardio') && type === x.id, () => setCardio(x.id), { title: x.detail }))}
            </div>
            <p className="muted small">
              {day.includes('hiit') ? 'Short hard intervals with easy recovery, matched to your running level.'
                : type ? `${newRunner && type === 'easy' ? 'Short easy jogs with walking between, to build up to running' : CARDIO_TYPES.find((x) => x.id === type)!.detail}.`
                  : 'Changes from session to session, to suit your running level.'}
            </p>
          </div>
        )}
      </>)}
      {section('Boxing and Muay Thai', <>
        <div className="trigger-list">
          {STRIKE_ARTS.map((art) => chip(art, ART_LABEL[art], day.includes(art), () => setStrike(art, day.includes(art) ? null : strikeOf(art)), { title: detailOf(art), hint: day.includes(art) ? undefined : hints?.get(art) }))}
        </div>
        {STRIKE_ARTS.filter((art) => day.includes(art)).map((art) => (
          <div key={art} className="day-menu">
            <p className="small"><strong>What should {ART_LABEL[art] === 'Boxing' ? 'boxing' : ART_LABEL[art]} work on?</strong></p>
            <div className="trigger-list">
              {STRIKE_TYPES[art].map((x) => chip(x.id, x.label, strikeOf(art) === x.id, () => setStrike(art, x.id), { title: x.detail }))}
            </div>
            <p className="muted small">{strikeType(art, strikeOf(art)).detail}.</p>
          </div>
        ))}
      </>)}
    </>
  )
}
