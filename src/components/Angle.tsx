import { Fragment } from 'react'
import { angleParts } from '../lib/angles'

const L = 14 // ray length
const R = 7 // arc radius
const PAD = 1.5

const pt = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return { x: +(r * Math.cos(a)).toFixed(2), y: +(-r * Math.sin(a)).toFixed(2) }
}

/**
 * A small drawing of an angle: a flat line, a line raised to `deg`, and the arc between them.
 * A range (`to`) shades the band from `deg` to `to`. Decorative: the text beside it says the number.
 */
export function AngleGlyph({ deg, to }: { deg: number; to?: number }) {
  const hi = to ?? deg
  const minX = Math.min(0, pt(L, hi).x)
  const vbW = L - minX + 2 * PAD
  const vbH = L + 2 * PAD
  const end = pt(L, hi)
  const arcEnd = pt(R, hi)
  const lo = pt(L, deg)
  return (
    <svg className="angle-glyph" viewBox={`${minX - PAD} ${-L - PAD} ${vbW} ${vbH}`} width={`${((1.5 * vbW) / vbH).toFixed(2)}em`} height="1.5em" aria-hidden focusable="false">
      {to !== undefined && (
        <>
          <path className="angle-band" d={`M0 0 L${lo.x} ${lo.y} A${L} ${L} 0 0 0 ${end.x} ${end.y} Z`} />
          <line className="angle-ray faint" x1={0} y1={0} x2={lo.x} y2={lo.y} />
        </>
      )}
      <line className="angle-base" x1={0} y1={0} x2={L} y2={0} />
      {to === undefined && deg === 90
        ? <path className="angle-arc" d={`M${R * 0.7} 0 V${-R * 0.7} H0`} />
        : <path className="angle-arc" d={`M${R} 0 A${R} ${R} 0 0 0 ${arcEnd.x} ${arcEnd.y}`} />}
      <line className="angle-ray" x1={0} y1={0} x2={end.x} y2={end.y} />
    </svg>
  )
}

/** Text with a small angle drawing after every angle it mentions ("Bench at about 30°"). */
export function AngleText({ children }: { children: string }) {
  const parts = angleParts(children)
  if (!parts.some((p) => p.deg !== undefined)) return <>{children}</>
  return (
    <>
      {parts.map((p, i) => p.deg === undefined
        ? <Fragment key={i}>{p.text}</Fragment>
        : <span key={i} className="angle-mention">{p.text}<AngleGlyph deg={p.deg} to={p.to} /></span>)}
    </>
  )
}
