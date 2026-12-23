import { useState } from 'react'
import { DAY_PART_LABEL, isLiftDay, SHORT_PART, type DayPart, type TrainingGoal } from '../data/training'
import { DAYS } from '../lib/plan-utils'
import { FREQUENCY_CLAIMS, PLAN_CLAIMS, type RestIssue, type WeekAdvice, type WeekOption } from '../lib/weekPlan'
import { Icon } from './Icon'
import { Why } from './ui'

const FOR_GOAL: Record<TrainingGoal, string> = {
  hypertrophy: 'building muscle', recomp: 'losing fat and keeping muscle', strength: 'getting stronger', health: 'health and fitness',
}

/** Under the day strip: which muscles don't get enough rest, and on which days. */
export function RestCheck({ issues, advice, goal }: { issues: RestIssue[]; advice: WeekAdvice | null; goal: TrainingGoal }) {
  if (!issues.length) {
    const best = advice && !advice.options.length && !advice.tip
    return (
      <p className="small rest-ok">
        <Icon name="check" size={14} />
        <span>
          {best ? `Good week for ${FOR_GOAL[goal]}: every muscle has time to recover between days.` : 'Every muscle has time to recover between days.'}{' '}
          <Why claims={best ? [PLAN_CLAIMS.rest, FREQUENCY_CLAIMS[goal]] : [PLAN_CLAIMS.rest]} convention={PLAN_CLAIMS.rest.convention} />
        </span>
      </p>
    )
  }
  const claims = [...new Set(issues.map((x) => x.claim))]
  return (
    <div className="rest-check">
      <p className="small"><strong>{issues.some((x) => x.from !== null) ? 'Not enough rest' : 'Worth moving'}</strong></p>
      <ul className="strain-list small">
        {issues.map((x) => (
          <li key={`${x.weekday}-${x.from}`} className={`strain-item level-${x.level}`}>
            <span><strong>{DAYS[x.weekday]}</strong> · {x.text}</span>
          </li>
        ))}
      </ul>
      <Why claims={claims} convention={claims.map((c) => c.convention).filter(Boolean).join(' ')} />
    </div>
  )
}

const dayName = (d: DayPart[]) => (d.length ? d.map((x) => DAY_PART_LABEL[x]).join(' and ') : 'rest')

function Option({ option, onUse }: { option: WeekOption; onUse: () => void }) {
  return (
    <li className="week-option">
      <strong className="small">{option.title}</strong>
      <ol className="week-mini" aria-label={option.title}>
        {option.week.map((d, i) => (
          <li key={i} className={option.changed.includes(i) ? 'changed' : ''} aria-label={`${DAYS[i]}: ${dayName(d)}${option.changed.includes(i) ? ', changed' : ''}`}>
            <span className="day-cell-name">{DAYS[i]}</span>
            {d.length ? d.map((x) => <span key={x} className={isLiftDay(x) ? 'week-mini-lift' : 'week-mini-extra'}>{SHORT_PART[x]}</span>) : <span className="muted">Rest</span>}
          </li>
        ))}
      </ol>
      <ul className="small week-reasons">
        {option.reasons.map((r) => <li key={r}>{r}</li>)}
        {option.issues.map((x) => <li key={`${x.weekday}-${x.from}`} className="muted">Still tight on {DAYS[x.weekday]}: {x.text.charAt(0).toLowerCase() + x.text.slice(1)}.</li>)}
        {option.droppedFocus > 0 && <li className="muted">Fine-tuning on {option.droppedFocus === 1 ? 'one day' : `${option.droppedFocus} days`} (muscle parts and training style) will be reset.</li>}
        {option.dropped > 0 && <li className="muted">Exercises you added or removed on {option.dropped === 1 ? 'one day' : `${option.dropped} days`} can’t move with it and will be reset.</li>}
      </ul>
      <button type="button" className="secondary small" onClick={onUse}>Use this week</button>
    </li>
  )
}

/** Better weeks for the goal. Opens by itself when the current week has a rest problem. */
export function WeekSuggestions({ advice, issues, goal, onUse }: {
  advice: WeekAdvice
  issues: RestIssue[]
  goal: TrainingGoal
  onUse: (o: WeekOption) => void
}) {
  const [toggled, setToggled] = useState<boolean | null>(null)
  const { options, tip } = advice
  const open = toggled ?? issues.length > 0
  const planIssues = issues.filter((x) => !x.fromLog)
  const why = <Why claims={advice.claims} convention={advice.note} />

  if (!options.length) {
    if (!issues.length && !tip) return null
    if (issues.length && !planIssues.length) {
      return <p className="muted small">This comes from what you logged, not from your plan. Swap today with a later day, or go lighter on those muscles.</p>
    }
    return (
      <p className="muted small">
        {tip ?? 'No other week with this many lifting days works clearly better. One lifting day less would give those muscles more rest.'} {why}
      </p>
    )
  }
  return (
    <div className="week-suggest">
      <button type="button" className="link small week-suggest-toggle" aria-expanded={open} onClick={() => setToggled(!open)}>
        <Icon name="sparkles" size={14} /> {options.length === 1 ? 'A better week' : `${options.length} better weeks`} for {FOR_GOAL[goal]}
      </button>
      {open && (
        <>
          <ul className="week-options">
            {options.map((o) => <Option key={o.title} option={o} onUse={() => onUse(o)} />)}
          </ul>
          {tip && <p className="muted small">{tip}</p>}
          {why}
        </>
      )}
    </div>
  )
}
