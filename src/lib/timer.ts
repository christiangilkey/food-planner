import { useEffect, useState, useSyncExternalStore } from 'react'
import type { IntervalSpec } from './running'

/**
 * The Train tab's rest timer and stopwatch. Times are stored as timestamps, so they keep counting
 * while you switch tabs, lock the phone or reload. Kept in its own storage key, not the app state:
 * it's a moment-to-moment tool, so it isn't part of backups.
 */

export interface TimerState {
  tab: 'rest' | 'watch'
  /** Stopwatch: ms counted before `startedAt` (from earlier runs), plus lap times as total ms. */
  watch: { startedAt: number | null; base: number; laps: number[] }
  /** Rest timer: when it ends while running, ms left while paused, and the chosen length. */
  rest: { endsAt: number | null; left: number; total: number; done: boolean }
  /** Interval timer for one HIIT or tempo block: "Start lap" runs a rep, "Start break" starts the rest. */
  interval?: IntervalRun
}

export type IntervalPhase = 'idle' | 'work' | 'rest' | 'ready' | 'done'

export interface IntervalRun {
  /** Which exercise row it belongs to, so the timer shows under the right one. */
  key: string
  reps: number
  sets: number
  workSec?: number
  workM?: number
  restSec: number
  setRestSec: number
  phase: IntervalPhase
  /** The rep and set being run (or next up), counted from 1. */
  rep: number
  set: number
  startedAt: number | null
  endsAt: number | null
  /** Each finished rep's time in ms, in order. */
  laps: number[]
  /** Start the next rep by itself when a break ends. */
  auto: boolean
  /** Seconds to get ready before the first rep. */
  leadSec?: number
  noun?: IntervalSpec['noun']
}

const KEY = 'food-planner:timer'
const initial = (): TimerState => ({
  tab: 'rest',
  watch: { startedAt: null, base: 0, laps: [] },
  rest: { endsAt: null, left: 120_000, total: 120_000, done: false },
})

function read(): TimerState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...initial(), ...JSON.parse(raw) }
  } catch { /* private mode or bad data: start fresh */ }
  return initial()
}

let state: TimerState = read()
const listeners = new Set<() => void>()

function set(next: TimerState) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* not saved; still works this session */ }
  listeners.forEach((l) => l())
  watchForEnd()
}

/** "Erase everything": back to a fresh timer, with nothing left in storage. */
export function timerErase() {
  set(initial())
  try { localStorage.removeItem(KEY) } catch { /* nothing stored */ }
}

export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const getTimer = () => state

// ── Pure helpers ──

/** Stopwatch time in ms. */
export const elapsed = (w: TimerState['watch'], now: number) => w.base + (w.startedAt === null ? 0 : Math.max(0, now - w.startedAt))
/** Rest time left in ms, never below 0. */
export const remaining = (r: TimerState['rest'], now: number) => Math.min(r.total, Math.max(0, r.endsAt === null ? r.left : r.endsAt - now))

/** "2–3 min" → 120 s, "90 s" → 90 s: the low end of a rest range, in seconds. */
export function parseRest(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:[–-]\s*\d+(?:\.\d+)?)?\s*(min|s)\b/)
  if (!m) return null
  return Math.round(parseFloat(m[1]) * (m[2] === 'min' ? 60 : 1))
}

/** 75 000 ms → "1:15"; over an hour → "1:02:03". */
export function clock(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

// ── Actions ──

export const setTab = (tab: TimerState['tab']) => set({ ...state, tab })

export function watchToggle(now = Date.now()) {
  const w = state.watch
  set({ ...state, watch: w.startedAt === null ? { ...w, startedAt: now } : { ...w, base: elapsed(w, now), startedAt: null } })
}
export const watchLap = (now = Date.now()) => set({ ...state, watch: { ...state.watch, laps: [...state.watch.laps, elapsed(state.watch, now)] } })
export const watchReset = () => set({ ...state, watch: { startedAt: null, base: 0, laps: [] } })

/** Start a rest of `sec` seconds now (from a preset or an exercise's rest time). */
export function restStart(sec: number, now = Date.now()) {
  unlockSound()
  set({ ...state, tab: 'rest', rest: { endsAt: now + sec * 1000, left: sec * 1000, total: sec * 1000, done: false } })
}
export function restToggle(now = Date.now()) {
  const r = state.rest
  if (r.endsAt !== null) return set({ ...state, rest: { ...r, left: remaining(r, now), endsAt: null } })
  unlockSound()
  const left = r.done || r.left <= 0 ? r.total : r.left
  set({ ...state, rest: { ...r, left, endsAt: now + left, done: false } })
}
export function restAdd(sec: number, now = Date.now()) {
  const r = state.rest
  const add = sec * 1000
  set({ ...state, rest: r.endsAt !== null
    ? { ...r, endsAt: Math.max(now, r.endsAt) + add, total: r.total + add }
    : { ...r, left: (r.done ? 0 : r.left) + add, total: r.done ? add : r.total + add, done: false } })
}
export const restReset = () => set({ ...state, rest: { ...state.rest, endsAt: null, left: state.rest.total, done: false } })

// ── Interval timer ──

/** Get the interval timer ready for an exercise. Leaves one that's already running for it alone. */
export function intervalSetup(spec: IntervalSpec, key: string) {
  if (state.interval?.key === key) return
  set({ ...state, interval: {
    key, reps: spec.reps, sets: spec.sets ?? 1, workSec: spec.workSec, workM: spec.workM,
    restSec: spec.restSec, setRestSec: spec.setRestSec ?? spec.restSec,
    phase: 'idle', rep: 1, set: 1, startedAt: null, endsAt: null, laps: [], auto: true,
    ...(spec.leadSec ? { leadSec: spec.leadSec } : {}), ...(spec.noun ? { noun: spec.noun } : {}),
  } })
}

/** "Start lap": run the next rep now. Tapped during a break, it cuts the break short. */
export function lapStart(now = Date.now()) {
  const iv = state.interval
  if (!iv || iv.phase === 'work' || iv.phase === 'done') return
  unlockSound()
  // Time to put your gloves on and reach the bag, counted down like a break.
  if (iv.phase === 'idle' && iv.leadSec) return set({ ...state, interval: { ...iv, phase: 'rest', startedAt: now, endsAt: now + iv.leadSec * 1000 } })
  set({ ...state, interval: { ...iv, phase: 'work', startedAt: now, endsAt: iv.workSec ? now + iv.workSec * 1000 : null } })
}

/** "Start break": finish this rep, save its time, and count down the rest. */
export function breakStart(now = Date.now()) {
  const iv = state.interval
  if (!iv || iv.phase !== 'work' || iv.startedAt === null) return
  const laps = [...iv.laps, Math.max(0, now - iv.startedAt)]
  const lastRep = iv.rep >= iv.reps
  if (lastRep && iv.set >= iv.sets) {
    return set({ ...state, interval: { ...iv, laps, phase: 'done', startedAt: null, endsAt: null } })
  }
  const restSec = lastRep ? iv.setRestSec : iv.restSec
  set({ ...state, interval: {
    ...iv, laps, phase: 'rest', startedAt: now, endsAt: now + restSec * 1000,
    rep: lastRep ? 1 : iv.rep + 1, set: lastRep ? iv.set + 1 : iv.set,
  } })
}

export function intervalReset() {
  const iv = state.interval
  if (!iv) return
  set({ ...state, interval: { ...iv, phase: 'idle', rep: 1, set: 1, startedAt: null, endsAt: null, laps: [] } })
}
export function intervalToggleAuto() {
  const iv = state.interval
  if (iv) set({ ...state, interval: { ...iv, auto: !iv.auto } })
}
export function intervalClose() {
  const next = { ...state }
  delete next.interval
  set(next)
}

/** Total reps across all sets, and how many are done. */
export const intervalCount = (iv: IntervalRun) => ({ total: iv.reps * iv.sets, done: iv.laps.length })

/** ms shown on the big readout: counts down timed reps and breaks, counts up distance reps. */
export function intervalShown(iv: IntervalRun, now: number): number {
  if (iv.endsAt !== null) return Math.max(0, iv.endsAt - now)
  if (iv.phase === 'work' && iv.startedAt !== null) return Math.max(0, now - iv.startedAt)
  return 0
}

/** A timed rep or a break reached its end. No alert when it ended long ago (e.g. the page was reloaded). */
function intervalTick(now: number) {
  const iv = state.interval
  if (!iv || iv.endsAt === null || now < iv.endsAt) return
  const late = now - iv.endsAt > 2000
  const at = iv.endsAt
  // Very short bursts get one clear beep each way: high to go, low to stop.
  const short = (iv.workSec ?? 60) <= 10
  if (iv.phase === 'work') {
    breakStart(at)
    if (!late) alertDone(state.interval?.phase === 'done' ? 3 : short ? 1 : 2, 660)
  } else if (iv.phase === 'rest') {
    // The get-ready countdown always runs into the first rep: you already tapped start.
    if (iv.auto || !iv.laps.length) lapStart(at)
    else set({ ...state, interval: { ...iv, phase: 'ready', startedAt: null, endsAt: null } })
    if (!late) alertDone(short ? 1 : 3, 880)
  }
}

// ── Ending a countdown: one alert, wherever you are in the app ──

let endTimer: ReturnType<typeof setTimeout> | undefined
let intervalTimer: ReturnType<typeof setTimeout> | undefined
function watchForEnd() {
  clearTimeout(endTimer)
  clearTimeout(intervalTimer)
  const r = state.rest
  if (r.endsAt !== null) endTimer = setTimeout(finishRest, Math.max(0, r.endsAt - Date.now()))
  const iv = state.interval
  if (iv && iv.endsAt !== null) intervalTimer = setTimeout(() => intervalTick(Date.now()), Math.max(0, iv.endsAt - Date.now()))
  void keepAwake(iv?.phase === 'work' || iv?.phase === 'rest')
}

/** Keeps the screen on while reps are running: a locked phone can't beep, and gloves can't unlock it. */
let awake: { release: () => Promise<void> } | undefined
let wanted = false
async function keepAwake(on: boolean) {
  wanted = on
  try {
    if (!on) {
      const held = awake
      awake = undefined
      await held?.release()
    } else if (!awake && typeof document !== 'undefined' && document.visibilityState === 'visible') {
      const lock = await navigator.wakeLock?.request('screen')
      if (!lock) return
      if (!wanted) return void await lock.release()
      awake = lock
      lock.addEventListener('release', () => { if (awake === lock) awake = undefined })
    }
  } catch { /* not supported or refused: the timer still runs */ }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (wanted) void keepAwake(true) })
function finishRest() {
  if (state.rest.endsAt === null) return
  set({ ...state, rest: { ...state.rest, endsAt: null, left: 0, done: true } })
  alertDone()
}
watchForEnd()

let audio: AudioContext | undefined
/** Browsers only play sound after a tap, so get the audio ready when a timer is started. */
function unlockSound() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch { /* no sound available */ }
}
function alertDone(beeps = 3, freq = 880) {
  try { navigator.vibrate?.(beeps >= 3 ? [200, 100, 200, 100, 400] : beeps === 2 ? [250, 100, 250] : 300) } catch { /* no vibration */ }
  try {
    if (!audio) return
    // A few short beeps.
    for (let i = 0; i < beeps; i++) {
      const t = audio.currentTime + i * 0.3
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      osc.connect(gain).connect(audio.destination)
      osc.start(t)
      osc.stop(t + 0.22)
    }
  } catch { /* no sound */ }
}

// ── React ──

/** The timer state, re-rendering a few times a second while something is running. */
export function useTimer() {
  const t = useSyncExternalStore(subscribe, getTimer)
  const running = t.watch.startedAt !== null || t.rest.endsAt !== null || t.interval?.phase === 'work' || t.interval?.phase === 'rest'
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 250)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [running])
  // When nothing runs, the readouts don't depend on `now`.
  return { t, now, running }
}
