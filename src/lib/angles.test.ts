import { describe, expect, it } from 'vitest'
import { angleParts } from './angles'
import { EXERCISES } from '../data/exercises'
import { FORM } from '../data/form'

describe('angle mentions', () => {
  it('finds single angles and ranges, keeping the text whole', () => {
    const text = 'Bench at about 30°, elbows 45-70° out, or a 30–45° bench.'
    const parts = angleParts(text)
    expect(parts.map((p) => p.text).join('')).toBe(text)
    expect(parts.filter((p) => p.deg !== undefined).map((p) => [p.deg, p.to])).toEqual([[30, undefined], [45, 70], [30, 45]])
  })

  it('leaves oven and food temperatures alone', () => {
    expect(angleParts('Heat the oven to 425°F; cook to 165°F (74°C).').every((p) => p.deg === undefined)).toBe(true)
  })

  it('ends a sentence or the text', () => {
    expect(angleParts('Lower to about 90°.').map((p) => p.deg)).toEqual([undefined, 90, undefined])
    expect(angleParts('Hips and knees at 90°').at(-1)?.deg).toBe(90)
  })

  it('ignores numbers that are not drawable angles', () => {
    expect(angleParts('400° and 70-45°').every((p) => p.deg === undefined)).toBe(true)
  })

  it('every angle in the exercise guides is drawable', () => {
    const texts = [
      ...EXERCISES.map((e) => e.cue),
      ...Object.values(FORM).flatMap((g) => [...g.setup, ...g.execution, ...g.mistakes, g.breathing, g.easier, g.harder]),
    ]
    for (const t of texts.filter((t) => /\d\s?°(?![FC])/.test(t))) {
      expect(angleParts(t).some((p) => p.deg !== undefined), t).toBe(true)
    }
  })
})
