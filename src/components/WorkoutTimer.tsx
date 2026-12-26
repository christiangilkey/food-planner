import { useEffect, useRef, useState } from 'react'
import {
  breakStart, clock, elapsed, intervalClose, intervalCount, intervalReset, intervalSetup, intervalShown, intervalToggleAuto,
  lapStart, parseRest, remaining, restAdd, restReset, restStart, restToggle, setTab, useTimer, watchLap, watchReset, watchToggle,
} from '../lib/timer'
import type { IntervalSpec } from '../lib/running'
import { Icon } from './Icon'

const PRESETS = [60, 90, 120, 180]

/**
 * The rest timer in one line, for the top of an exercise: start this exercise's rest, pause,
 * add 15 seconds or reset. It's the same timer as the Train tab's, so it keeps counting anywhere.
 */
export function RestBar({ rest }: { rest?: string }) {
  const { t, now } = useTimer()
  const left = remaining(t.rest, now)
  const on = t.rest.endsAt !== null
  const paused = !on && !t.rest.done && left > 0 && left < t.rest.total
  const sec = rest ? parseRest(rest) : null
  const pct = t.rest.total > 0 ? (left / t.rest.total) * 100 : 0
  return (
    <section className={`rest-bar ${on ? 'running' : ''} ${t.rest.done ? 'done' : ''}`} aria-label="Rest timer">
      <div className="rest-bar-row">
        <span className="rest-bar-time" aria-live="polite">
          <Icon name="timer" size={16} /> {t.rest.done ? 'Time’s up' : on || paused ? clock(left) : sec ? `Rest ${rest}` : 'Rest timer'}
        </span>
        <div className="rest-bar-actions">
          {on || paused
            ? <button className="secondary small with-icon" onClick={() => restToggle()}><Icon name={on ? 'pause' : 'play'} size={15} /> {on ? 'Pause' : 'Resume'}</button>
            : <button className="primary small with-icon" onClick={() => restStart(sec ?? 90)}><Icon name="play" size={15} /> Start {clock((sec ?? 90) * 1000)}</button>}
          <button className="secondary small" onClick={() => restAdd(15)} aria-label="Add 15 seconds">+15 s</button>
          <button className="ghost small icon-only" onClick={restReset} aria-label="Reset the rest timer"><Icon name="reset" size={16} /></button>
        </div>
      </div>
      <div className="timer-bar" aria-hidden="true"><span style={{ width: `${t.rest.done || (!on && !paused) ? 0 : pct}%` }} /></div>
    </section>
  )
}

/** Rest timer and stopwatch for the gym. A small pill follows you down the page while one is running. */
export function WorkoutTimer() {
  const { t, now, running } = useTimer()
  const card = useRef<HTMLElement>(null)
  const [inView, setInView] = useState(true)

  useEffect(() => {
    const el = card.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const restLeft = remaining(t.rest, now)
  const restOn = t.rest.endsAt !== null
  const watchMs = elapsed(t.watch, now)
  const watchOn = t.watch.startedAt !== null
  const pct = t.rest.total > 0 ? (restLeft / t.rest.total) * 100 : 0
  const laps = t.watch.laps

  return (
    <>
      <section ref={card} className="card workout-timer" aria-label="Workout timer">
        <div className="segmented" role="tablist">
          <button role="tab" aria-selected={t.tab === 'rest'} className={t.tab === 'rest' ? 'on' : ''} onClick={() => setTab('rest')}>
            Rest timer{restOn && t.tab !== 'rest' && <span className="seg-badge">{clock(restLeft)}</span>}
          </button>
          <button role="tab" aria-selected={t.tab === 'watch'} className={t.tab === 'watch' ? 'on' : ''} onClick={() => setTab('watch')}>
            Stopwatch{watchOn && t.tab !== 'watch' && <span className="seg-badge">{clock(watchMs)}</span>}
          </button>
        </div>

        {t.tab === 'rest' ? (
          <>
            <div className={`timer-readout ${t.rest.done ? 'done' : ''}`} aria-live="polite">
              {t.rest.done ? 'Time’s up' : clock(restLeft)}
            </div>
            <div className="timer-bar" aria-hidden="true"><span style={{ width: `${t.rest.done ? 0 : pct}%` }} /></div>
            <div className="timer-presets">
              {PRESETS.map((s) => (
                <button key={s} className={`toggle-chip ${!t.rest.done && t.rest.total === s * 1000 ? 'on' : ''}`} onClick={() => restStart(s)}>{clock(s * 1000)}</button>
              ))}
            </div>
            <div className="timer-actions">
              <button className="primary" onClick={() => restToggle()}>
                <Icon name={restOn ? 'pause' : 'play'} size={18} /> {restOn ? 'Pause' : t.rest.done ? 'Again' : 'Start'}
              </button>
              <button className="secondary" onClick={() => restAdd(15)} aria-label="Add 15 seconds"><Icon name="plus" size={16} /> 15 s</button>
              <button className="secondary icon-only" onClick={restReset} aria-label="Reset the rest timer"><Icon name="reset" size={18} /></button>
            </div>
            <p className="muted small timer-hint">Tap a rest time under any exercise to start it. Your phone buzzes and beeps when time’s up, if the app is open.</p>
          </>
        ) : (
          <>
            <div className="timer-readout">{clock(watchMs)}</div>
            <div className="timer-actions">
              <button className="primary" onClick={() => watchToggle()}>
                <Icon name={watchOn ? 'pause' : 'play'} size={18} /> {watchOn ? 'Pause' : watchMs > 0 ? 'Resume' : 'Start'}
              </button>
              <button className="secondary" onClick={() => watchLap()} disabled={!watchOn}><Icon name="flag" size={16} /> Lap</button>
              <button className="secondary icon-only" onClick={watchReset} aria-label="Reset the stopwatch"><Icon name="reset" size={18} /></button>
            </div>
            {laps.length > 0 && (
              <ol className="timer-laps">
                {laps.map((ms, i) => ({ ms, i, split: ms - (laps[i - 1] ?? 0) })).reverse().slice(0, 6).map(({ ms, i, split }) => (
                  <li key={i}><span className="muted">Lap {i + 1}</span><span>{clock(split)}</span><span className="muted">{clock(ms)}</span></li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>

      {running && !inView && (
        <button className="timer-pill" onClick={() => card.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} aria-label="Show the timer">
          <Icon name="timer" size={16} />
          {restOn ? <>{clock(restLeft)} <span>rest</span></> : <>{clock(watchMs)}</>}
        </button>
      )}
    </>
  )
}

/**
 * Interval timer for one block of reps: "Start lap" runs a rep, "Start break" ends it and counts
 * down the rest. Timed reps end by themselves; distance reps end when you tap "Start break".
 */
export function IntervalTimer({ spec, itemKey }: { spec: IntervalSpec; itemKey: string }) {
  const { t, now } = useTimer()
  const iv = t.interval?.key === itemKey ? t.interval : undefined
  if (!iv) {
    return (
      <button type="button" className="secondary small with-icon interval-open" onClick={(e) => { e.stopPropagation(); intervalSetup(spec, itemKey) }}>
        <Icon name="timer" size={15} /> {spec.noun === 'round' ? 'Round timer' : 'Interval timer'}
      </button>
    )
  }
  const { total, done } = intervalCount(iv)
  const shown = intervalShown(iv, now)
  const phaseMs = iv.phase === 'work' ? (iv.workSec ?? 0) * 1000 : iv.phase === 'rest' && iv.startedAt !== null && iv.endsAt !== null ? iv.endsAt - iv.startedAt : 0
  const pct = phaseMs > 0 ? (shown / phaseMs) * 100 : 0
  const repNo = done + (iv.phase === 'done' ? 0 : 1)
  const what = iv.workM ? `${iv.workM} m` : clock((iv.workSec ?? 0) * 1000)
  const noun = iv.noun ?? 'rep'
  const Noun = noun[0].toUpperCase() + noun.slice(1)
  const label =
    iv.phase === 'rest' && !iv.laps.length ? 'Get ready'
    : iv.noun && iv.phase === 'work' ? `${Noun} ${repNo}: go`
    : iv.phase === 'work' ? (iv.workM ? `Rep ${repNo}: run ${what}` : `Rep ${repNo}: go hard`)
    : iv.phase === 'rest' ? `Break, then ${noun} ${repNo}`
    : iv.phase === 'ready' ? `Ready for ${noun} ${repNo}`
    : iv.phase === 'done' ? `All ${noun}s done`
    : iv.sets > 1 ? `${iv.sets} sets of ${iv.reps} × ${what}` : `${total} ${noun}s of ${what}`
  const avg = iv.laps.length ? iv.laps.reduce((a, b) => a + b, 0) / iv.laps.length : 0
  return (
    <section className={`interval-timer phase-${iv.phase}`} aria-label="Interval timer" onClick={(e) => e.stopPropagation()}>
      <div className="row-between">
        <strong className="interval-label" aria-live="polite">{label}</strong>
        <span className="muted small">{Math.min(repNo, total)} of {total}{iv.sets > 1 ? ` · set ${Math.min(iv.set, iv.sets)} of ${iv.sets}` : ''}</span>
      </div>
      {iv.phase !== 'done' && (
        <>
          <div className="interval-readout" aria-hidden={iv.phase === 'idle'}>{iv.phase === 'idle' || iv.phase === 'ready' ? what : clock(shown)}</div>
          <div className="timer-bar" aria-hidden="true"><span style={{ width: `${iv.phase === 'rest' ? pct : iv.phase === 'work' && iv.workSec ? 100 - pct : 0}%` }} /></div>
          <div className="timer-actions">
            <button className="primary" onClick={() => lapStart()} disabled={iv.phase === 'work'}><Icon name="play" size={16} /> {iv.noun ? (iv.phase === 'rest' ? 'Go now' : 'Start') : 'Start lap'}</button>
            <button className="secondary" onClick={() => breakStart()} disabled={iv.phase !== 'work'}><Icon name="pause" size={16} /> {iv.noun ? 'Rest now' : 'Start break'}</button>
            <button className="secondary icon-only" onClick={intervalReset} aria-label="Start the reps again"><Icon name="reset" size={16} /></button>
          </div>
        </>
      )}
      {iv.phase === 'done' && (
        <p className="interval-done">{iv.noun ? `${iv.laps.length} ${noun}s, nice work` : `${iv.laps.length} reps · average ${clock(avg)}`}</p>
      )}
      <div className="row-between interval-foot">
        <button type="button" className={`toggle-chip ${iv.auto ? 'on' : ''}`} aria-pressed={iv.auto} onClick={intervalToggleAuto}>
          Next {noun} starts by itself
        </button>
        <button type="button" className="link small" onClick={intervalClose}>Close</button>
      </div>
      {iv.laps.length > 0 && !iv.noun && (
        <ol className="timer-laps">
          {iv.laps.map((ms, i) => (
            <li key={i}><span>Rep {i + 1}</span><span className="muted">{iv.sets > 1 ? `set ${Math.floor(i / iv.reps) + 1}` : ''}</span><span>{clock(ms)}</span></li>
          ))}
        </ol>
      )}
    </section>
  )
}
