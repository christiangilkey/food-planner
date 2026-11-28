/** A run of plain text, or an angle the text mentions ("30°", "45-70°", "30–45°"). */
export type AnglePart = { text: string; deg?: undefined; to?: undefined } | { text: string; deg: number; to?: number }

// A number of degrees, optionally a range, not followed by F or C (oven and food temperatures).
const ANGLE = /(\d{1,3})(?:\s?[-–]\s?(\d{1,3}))?\s?°(?![FC])/g

/** Split text into plain runs and angle mentions, so each angle can get a small drawing beside it. */
export function angleParts(text: string): AnglePart[] {
  const out: AnglePart[] = []
  let at = 0
  for (const m of text.matchAll(ANGLE)) {
    const deg = Number(m[1])
    const to = m[2] !== undefined ? Number(m[2]) : undefined
    if (deg > 180 || (to !== undefined && (to > 180 || to <= deg))) continue
    if (m.index > at) out.push({ text: text.slice(at, m.index) })
    out.push(to === undefined ? { text: m[0], deg } : { text: m[0], deg, to })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
