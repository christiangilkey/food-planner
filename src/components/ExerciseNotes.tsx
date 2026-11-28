import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_NOTE_CHARS } from '../lib/backup'
import type { ViewProps } from './ui'

/** How long typing has to pause before the note is written to storage. */
const SAVE_DELAY_MS = 400

/**
 * The user's own notes for one exercise (seat height, grip, cues that help, how it felt). They stay
 * with the exercise from day to day. There's no save button: the note saves a moment after typing
 * stops, and right away when the box loses focus, the sheet closes or the app goes to the background.
 */
export function ExerciseNotes({ id, name, state, update }: ViewProps & { id: string; name: string }) {
  const [text, setText] = useState(() => state.exerciseNotes?.[id] ?? '')
  const [saved, setSaved] = useState(false)
  const pending = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const v = pending.current
    if (v === null) return
    pending.current = null
    update((s) => {
      const notes = { ...s.exerciseNotes }
      if (v.trim()) notes[id] = v.slice(0, MAX_NOTE_CHARS)
      else delete notes[id]
      return { ...s, exerciseNotes: notes }
    })
    setSaved(true)
  }, [id, update])

  // Save anything still waiting when the sheet closes or the app is hidden.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  const change = (v: string) => {
    setText(v)
    setSaved(false)
    pending.current = v
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY_MS)
  }

  return (
    <section className="exercise-notes" aria-label={`Notes for ${name}`}>
      <div className="row-between">
        <h3><label htmlFor={`notes-${id}`}>Notes</label></h3>
        <span className="muted small" aria-live="polite">{saved ? 'Saved' : text ? '' : 'Saves as you type'}</span>
      </div>
      <textarea id={`notes-${id}`} rows={3} maxLength={MAX_NOTE_CHARS} value={text}
        placeholder="Seat height, grip, cues that help, how it felt…"
        onChange={(e) => change(e.target.value)} onBlur={flush} />
    </section>
  )
}
