import { useMemo, useState } from 'react'
import type { Tab } from '../App'
import { RECIPE_BY_ID } from '../data/recipes'
import { hasCondition, planViolations } from '../lib/conditions'
import { computeTargets } from '../lib/energy'
import { hasLooksGoal, puffiness } from '../lib/looks'
import { setEntry, type Pos } from '../lib/plan-utils'
import { dayEntries, dayTotals } from '../lib/planner'
import { daySchedule, formatTime, mealTimes, type ItemKind } from '../lib/schedule'
import { waterPlan } from '../lib/water'
import type { PlanEntry } from '../types'
import { Icon, type IconName } from './Icon'
import { MealSheet } from './MealCard'
import { mealBadges, SLOT_LABEL } from '../lib/meals'
import { servingTotals } from '../lib/nutrition'
import { mealTip } from '../lib/tips'
import { HungryPanel, LowEnergyPanel } from './QuickHelp'
import { CravingPanel } from './CravingPanel'
import { RecipeLink } from './RecipeViewer'
import { Chip, Cite, Sheet, type ViewProps } from './ui'

const KIND_ICON: Record<ItemKind, IconName> = { meal: 'meal', water: 'water', habit: 'sparkles', meds: 'pill', workout: 'dumbbell' }

interface Slot { pos: Pos; label: string; at: number; entry: PlanEntry | null }

/** Today: what to eat next, the rest of the day, water, and quick help. */
export function TodayView({ state, update, goTo }: ViewProps & { goTo: (t: Tab, section?: string) => void }) {
  // The time when the screen opened: picks today's day and the next meal.
  const [opened] = useState(() => new Date())
  const day = (opened.getDay() + 6) % 7
  const d = state.plan[day]
  const [open, setOpen] = useState<Pos | null>(null)
  const [help, setHelp] = useState<'hungry' | 'energy' | 'craving' | 'water' | null>(null)
  const [showSchedule, setShowSchedule] = useState(false)
  const targets = computeTargets(state.profile)
  const totals = dayTotals(d)
  const water = waterPlan(state.profile, d)
  const times = mealTimes(state.profile, d.snacks.length)
  const violations = useMemo(() => planViolations(state.profile, state.plan), [state.profile, state.plan])
  const hasPlan = state.plan.some((x) => dayEntries(x).length > 0)
  const change = (pos: Pos, entry: PlanEntry | null) => update((s) => ({ ...s, plan: setEntry(s.plan, pos, entry) }))

  const slots: Slot[] = [
    ...(['breakfast', 'lunch', 'dinner'] as const).map((slot): Slot => ({ pos: { day, slot }, label: SLOT_LABEL[slot], at: times[slot], entry: d[slot] })),
    ...d.snacks.map((entry, i): Slot => ({ pos: { day, slot: 'snack', snack: i }, label: d.snacks.length > 1 ? `Snack ${i + 1}` : 'Snack', at: times.snacks[i] ?? times.lunch, entry })),
  ].sort((a, b) => a.at - b.at)
  const now = opened.getHours() * 60 + opened.getMinutes()
  // The meal you're about to have, or are in the middle of (up to 45 minutes after its time).
  const nextIdx = slots.findIndex((s) => s.at >= now - 45)
  const next = nextIdx >= 0 ? slots[nextIdx] : null
  const rest = slots.filter((s) => s !== next)
  const date = opened.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  if (!hasPlan) {
    return (
      <div className="stack today">
        <p className="eyebrow">{date}</p>
        <section className="empty-state">
          <h1>Nothing planned yet</h1>
          <p>Make a week of meals that fit your body, health and budget. Today will show what to eat next.</p>
          <button className="primary" onClick={() => goTo('week')}>Plan my week</button>
        </section>
      </div>
    )
  }

  const puff = hasLooksGoal(state.profile) && totals.kcal > 0 ? puffiness(totals, state.profile) : null
  const nextRecipe = next?.entry ? RECIPE_BY_ID[next.entry.recipe] : undefined

  return (
    <div className="stack today">
      <p className="eyebrow">{date}</p>

      {violations.length > 0 && (
        <button className="banner link-card" onClick={() => goTo('week')}>
          <strong>This week doesn’t fit your health settings</strong>
          <span className="small">Open Food to make a new one</span>
        </button>
      )}

      {/* The one large thing on the page: what to eat next. */}
      {next ? (
        <section className="today-next">
          <p className="eyebrow">Next · {next.label.toLowerCase()} at {formatTime(next.at)}</p>
          {next.entry && nextRecipe ? (
            <>
              <h1 className="main-thing">{nextRecipe.name}</h1>
              <p className="today-meta">
                <MealFacts entry={next.entry} state={state} />
                {' · '}<button className="link" onClick={() => setOpen(next.pos)}>Change</button>
              </p>
              <MealExtras entry={next.entry} state={state} />
            </>
          ) : (
            <>
              <h1 className="main-thing">Nothing planned</h1>
              <p className="today-meta">Pick something that fits the rest of your day.</p>
            </>
          )}
        </section>
      ) : (
        <section className="today-next">
          <p className="eyebrow">Done for today</p>
          <h1 className="main-thing">That’s everything for today</h1>
        </section>
      )}

      <dl className="today-stats">
        <div><dt>{Math.round(totals.kcal).toLocaleString()}</dt><dd>of {targets.kcal.toLocaleString()} kcal</dd></div>
        <div><dt>{Math.round(totals.protein)} g</dt><dd>protein, {targets.protein} g aim</dd></div>
        <div>
          <dt><button className="stat-link" onClick={() => setHelp('water')}>{(water.drinkMl / 1000).toFixed(1)} L</button></dt>
          <dd>water to drink</dd>
        </div>
      </dl>

      {next?.entry && nextRecipe
        ? <RecipeLink id={nextRecipe.id} portion={next.entry.portion} className="primary main-button">See the recipe</RecipeLink>
        : next && <button className="primary main-button" onClick={() => setOpen(next.pos)}>Choose a meal</button>}

      <p className="today-help">
        <span className="muted">Not what you want?</span>
        <button className="link" onClick={() => setHelp('hungry')}>Hungry now</button>
        <button className="link" onClick={() => setHelp('energy')}>Low energy</button>
        <button className="link" onClick={() => setHelp('craving')}>Craving</button>
      </p>
      {puff && <p className={`small ${puff.tone === 'warn' ? 'warn-text' : 'muted'}`}>{puff.text}</p>}

      {rest.length > 0 && (
        <section>
          <h2>{next ? 'Rest of today' : 'Today’s meals'}</h2>
          <ul className="day-rows">
            {rest.map((s) => <MealRow key={`${s.pos.slot}-${s.pos.snack ?? 0}`} slot={s} state={state} onOpen={() => setOpen(s.pos)} />)}
          </ul>
        </section>
      )}

      <section>
        <button className="row-button" onClick={() => setShowSchedule(!showSchedule)} aria-expanded={showSchedule}>
          <span><strong>Full day schedule</strong><span className="muted small">Water, light, walks, medication</span></span>
          <Icon name={showSchedule ? 'chevronDown' : 'chevronRight'} />
        </button>
        {showSchedule && <Schedule state={state} day={day} />}
      </section>

      {open && <MealSheet pos={open} state={state} onChange={(e) => change(open, e)} onClose={() => setOpen(null)} />}
      {help === 'hungry' && <Sheet title="Hungry right now?" onClose={() => setHelp(null)}><HungryPanel state={state} /></Sheet>}
      {help === 'energy' && <Sheet title="Low on energy?" onClose={() => setHelp(null)}><LowEnergyPanel state={state} /></Sheet>}
      {help === 'craving' && <Sheet title="I’m craving…" onClose={() => setHelp(null)}><CravingPanel state={state} update={update} goTo={(t, sec) => { setHelp(null); goTo(t, sec) }} day={day} /></Sheet>}
      {help === 'water' && (
        <Sheet title="Your water today" onClose={() => setHelp(null)}>
          <p className="big-number">{(water.drinkMl / 1000).toFixed(1)} L to drink</p>
          <p className="muted">Food gives about {(water.fromFoodMl / 1000).toFixed(1)} L more, for about {(water.totalMl / 1000).toFixed(1)} L in all.</p>
          <ul className="explain">{water.explain.map((l) => <li key={l.text}>{l.text} <Cite ids={l.sources} convention={l.convention} /></li>)}</ul>
          <p className="note">Losing about 2% of body weight in water measurably dulls attention and thinking. <Cite ids={['wittbrodt', 'adan']} /> The full day schedule spreads the glasses out.</p>
        </Sheet>
      )}
    </div>
  )
}

/** One meal of the rest of the day: time on the left, what it is on the right. */
function MealRow({ slot, state, onOpen }: { slot: Slot; state: ViewProps['state']; onOpen: () => void }) {
  const r = slot.entry ? RECIPE_BY_ID[slot.entry.recipe] : undefined
  return (
    <li className="day-row">
      <span className="day-row-time">{formatTime(slot.at)}</span>
      <span className="day-row-body">
        {slot.entry && r
          ? <RecipeLink id={r.id} portion={slot.entry.portion} className="day-row-name" />
          : <span className="day-row-name muted">Nothing planned</span>}
        <span className="muted small">{slot.label}{slot.entry && r ? <> · <MealFacts entry={slot.entry} state={state} short /></> : null}</span>
      </span>
      <button className="ghost small" onClick={onOpen}>{slot.entry ? 'Change' : 'Choose'}</button>
    </li>
  )
}

/** Calories, protein (carbs with diabetes) and time for one planned meal. */
function MealFacts({ entry, state, short }: { entry: PlanEntry; state: ViewProps['state']; short?: boolean }) {
  const r = RECIPE_BY_ID[entry.recipe]
  if (!r) return null
  const t = servingTotals(r, entry.portion)
  const diabetes = hasCondition(state.profile, 't1d') || hasCondition(state.profile, 't2d')
  return (
    <>
      {Math.round(t.kcal)} kcal
      {!short && <> · {Math.round(t.protein)} g protein</>}
      {diabetes && <> · <span className="carbs">{Math.round(t.carbs)} g carbs</span></>}
      {!short && <> · {r.totalMin > r.activeMin + 5 ? `${r.activeMin} min hands-on` : `${r.activeMin} min`}</>}
      {entry.portion !== 1 && <> · {entry.portion}× portion</>}
      {entry.locked && <> · kept</>}
    </>
  )
}

/** The tip for the next meal and its badges. */
function MealExtras({ entry, state }: { entry: PlanEntry; state: ViewProps['state'] }) {
  const r = RECIPE_BY_ID[entry.recipe]
  if (!r) return null
  const tip = mealTip(r, entry.portion, state.profile)
  const badges = mealBadges(r, entry.portion, state)
  return (
    <>
      {badges.length > 0 && <div className="chips">{badges.map((b) => <Chip key={b.text} tone={b.tone}>{b.text}</Chip>)}</div>}
      {tip && <p className="meal-tip">{tip.text} <Cite ids={tip.sources} /></p>}
    </>
  )
}

function Schedule({ state, day }: { state: ViewProps['state']; day: number }) {
  const d = state.plan[day]
  const items = daySchedule(state.profile, d, waterPlan(state.profile, d))
  return (
    <ol className="timeline">
      {items.map((item, i) => {
        const entry = item.slot === 'snack' ? d.snacks[item.snackIndex ?? 0] : item.slot ? d[item.slot] : null
        const r = entry ? RECIPE_BY_ID[entry.recipe] : undefined
        return (
          <li key={i} className={`kind-${item.kind}`}>
            <span className="t-time">{formatTime(item.at)}</span>
            <span className="t-icon"><Icon name={KIND_ICON[item.kind]} size={16} /></span>
            <span className="t-body">
              <strong>{item.label}</strong>
              {r && entry && <span> · <RecipeLink id={r.id} portion={entry.portion} /></span>}
              {item.detail && !r && <span className="muted small t-detail">{item.detail} {item.sources && <Cite ids={item.sources} />}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
