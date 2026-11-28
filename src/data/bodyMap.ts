import type { Muscle } from './training'

/**
 * Outline and muscle shapes for the body map, front and back. Each shape is a list of points on the
 * figure's left half (x 0–50 of a 100 × 226 frame); the right half is the mirror image. Points are
 * joined with a smooth curve.
 */

type Pt = [number, number]

export interface MuscleShape { muscle: Muscle; pts: Pt[] }

export const FIGURE = { w: 100, h: 226, cx: 50 }

/** Left half of the silhouette, from the neck down and round to the crotch. */
export const OUTLINE_HALF: Pt[] = [
  [45, 25], [44, 32], [37, 35.5], [28, 38.5], [22.5, 44], [19.5, 57], [17.5, 71], [16, 80], [13.5, 94], [11.5, 107],
  [9, 113], [9.5, 120.5], [13.5, 123], [16.5, 118], [17, 108], [20.5, 95], [23.5, 81], [26.5, 66], [30.5, 56],
  [32.5, 70], [33, 86], [31.5, 100], [30.5, 118], [31.5, 140], [34.5, 158], [33.5, 172], [35.5, 190], [38.5, 207],
  [35.5, 214], [37, 218.5], [44.5, 218.5], [46, 208], [47, 190], [47.5, 172], [47, 158], [48, 132], [50, 113],
]

export const HEAD = { cx: 50, cy: 13, rx: 9, ry: 11 }

export const FRONT: MuscleShape[] = [
  { muscle: 'back', pts: [[45.5, 30.5], [40.5, 33.5], [35.5, 36], [41, 36.8], [46, 35.5]] }, // upper traps
  { muscle: 'shoulders', pts: [[35.5, 37], [29.5, 38.5], [24, 44], [22.5, 52], [26.5, 54], [31, 47.5], [35, 42.5]] },
  { muscle: 'chest', pts: [[48.8, 39.5], [41, 38.3], [36, 40.5], [31.5, 48.5], [33.5, 55.5], [40.5, 58.3], [48.8, 56.5]] },
  { muscle: 'biceps', pts: [[27.5, 55.5], [23.5, 58.5], [21.5, 66], [21.5, 74], [24, 78.5], [26.5, 72], [28.5, 62]] },
  { muscle: 'abs', pts: [[48.8, 60.5], [44.5, 60.5], [44, 68], [44, 77], [44, 86], [44.8, 97], [48.8, 101]] },
  { muscle: 'abs', pts: [[42.5, 60], [37, 63.5], [35, 72], [35.5, 84], [38.5, 95], [42.5, 92], [43, 74]] },
  { muscle: 'quads', pts: [[37.5, 104], [33, 116], [32.5, 130], [34.5, 144], [38, 152], [40.5, 140], [40.8, 121]] }, // outer
  { muscle: 'quads', pts: [[43.5, 106], [41.6, 118], [41.6, 134], [42.6, 148], [45, 141], [46.3, 124], [45.8, 110]] }, // middle
  { muscle: 'quads', pts: [[44, 146], [41.5, 151], [42, 156.5], [45.5, 157], [47.3, 151]] }, // inner teardrop
  { muscle: 'calves', pts: [[36.5, 163], [35, 175], [37, 189], [40, 185], [40.5, 171]] },
]

/** Muscles the map doesn't track (forearms, inner thighs, shins), drawn quietly for shape. */
export const FRONT_REST: Pt[][] = [
  [[22, 80], [17.5, 92], [14.5, 104], [16.5, 106], [20, 96], [23.5, 84]], // forearm
  [[47.2, 114], [46.9, 124], [47.8, 137], [48.8, 127], [49, 116]], // adductors
  [[42.5, 163], [41.8, 176], [42.5, 196], [44.8, 186], [45.5, 172], [44.8, 163]], // shin
]

/** Lines that suggest the six-pack, drawn over the abs. */
export const AB_LINES: [Pt, Pt][] = [[[44.4, 69], [48.8, 69]], [[44.2, 78], [48.8, 78]], [[44.4, 87.5], [48.8, 87.5]]]

export const BACK: MuscleShape[] = [
  { muscle: 'back', pts: [[50, 28.5], [44.5, 31.5], [37, 36.5], [39.5, 42], [45, 47.5], [50, 59]] }, // traps
  { muscle: 'shoulders', pts: [[32, 38.5], [25.5, 42], [22.5, 50], [27, 52.5], [32, 46.5]] },
  { muscle: 'back', pts: [[37.5, 43.5], [33, 47], [34.5, 52], [39.5, 51], [42, 47.5]] }, // upper back by the shoulder blade
  { muscle: 'back', pts: [[46, 51], [40, 52.5], [34.5, 55.5], [34, 65], [37.5, 76], [43, 84], [47.5, 79], [48.5, 64]] }, // lats
  { muscle: 'back', pts: [[48.8, 81], [45, 85], [44, 96], [48.8, 99.5]] }, // lower back
  { muscle: 'triceps', pts: [[27.5, 54.5], [22.5, 58], [20.5, 66], [21, 76.5], [24, 78.5], [27, 70], [29, 60]] },
  { muscle: 'glutes', pts: [[49, 102], [42, 100.5], [35.5, 104.5], [33, 114], [36, 124], [43, 126.5], [49, 122]] },
  { muscle: 'hamstrings', pts: [[36.5, 129], [34.5, 140], [36, 152], [39.5, 157.5], [41, 146], [40.5, 132]] }, // outer head
  { muscle: 'hamstrings', pts: [[42.5, 129.5], [41.8, 142], [42, 155], [45, 152], [47, 140], [46.5, 130.5]] }, // inner heads
  { muscle: 'calves', pts: [[37.5, 163.5], [35.8, 174], [37.5, 186], [40.5, 189], [41.2, 176], [40.8, 165]] }, // outer head
  { muscle: 'calves', pts: [[42.5, 164], [41.8, 177], [42.3, 191], [45.5, 187], [46.5, 175], [45, 164.5]] }, // inner head
]

export const BACK_REST: Pt[][] = [
  [[22.5, 80], [18, 92], [14.8, 104], [16.8, 106], [20.5, 96], [24, 84]], // forearm
]

export const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [2 * FIGURE.cx - x, y])

/** A closed smooth curve through the points (Catmull-Rom as cubic Béziers). */
export function smooth(pts: Pt[], closed = true): string {
  const n = pts.length
  const at = (i: number) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]
  const f = (v: number) => +v.toFixed(2)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`
  }
  return closed ? `${d} Z` : d
}

/** The whole outline: left half down, right half back up. */
export const outlinePath = () => smooth([...OUTLINE_HALF, ...mirror(OUTLINE_HALF).reverse().slice(1)])

/** Both sides of a muscle shape. */
export const shapePaths = (s: MuscleShape) => [smooth(s.pts), smooth(mirror(s.pts))]
