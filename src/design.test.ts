import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * Guard for DESIGN.md. Counts the things the design rules forbid and fails when a count goes up.
 * When you fix one, lower its number in BASELINE so it can't come back.
 */
const BASELINE = {
  /** Hex, rgb() or hsl() colours below the token block in index.css. */
  rawColours: 0,
  /** font-size values that are not a --t-* token (or inherit). The body map's 7px caption is in SVG units. */
  offScaleFontSizes: 2,
  /** box-shadow anywhere but the floating things, or any shadow other than --float. */
  shadowsOutsideFloating: 0,
  /** font-weight values other than 400, 600 or 700. */
  offScaleWeights: 0,
  /** Capitals-only labels. */
  uppercase: 0,
  /** Gradients, glows and other decoration. */
  gradients: 0,
  /** var(--x) that the token block doesn't define. */
  unknownTokens: 0,
  /** Hex colours in components (the logo's own colours excepted). */
  componentColours: 0,
}

/** Things that float over the page and may carry the one shadow. */
const FLOATING = ['.sheet', '.timer-pill', '.share-toast', '.shop-done.sticky-action', '.rest-bar']

const SCALE = new Set(['12', '14', '16', '20', '26', '34', '48'])
const src = join(process.cwd(), 'src')
const css = readFileSync(join(src, 'index.css'), 'utf8')
const marker = '/* ── End of tokens'
const [tokens, rules] = [css.slice(0, css.indexOf(marker)), css.slice(css.indexOf(marker))]

/** Every `selector { declarations }` pair below the tokens, with comments and data URIs removed. */
function declarations(text: string): { selector: string; prop: string; value: string }[] {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("data:[^"]*"\)/g, 'url()')
  const out: { selector: string; prop: string; value: string }[] = []
  // Innermost blocks only: @media wrappers contain rules of their own.
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim()
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':')
      if (i > 0) out.push({ selector, prop: d.slice(0, i).trim(), value: d.slice(i + 1).trim() })
    }
  }
  return out
}

function count() {
  const decls = declarations(rules)
  const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
  const components = readdirSync(join(src, 'components'))
    .filter((f) => f.endsWith('.tsx') && f !== 'Logo.tsx')
    .map((f) => readFileSync(join(src, 'components', f), 'utf8'))
  return {
    rawColours: decls.filter((d) => /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i.test(d.value)).length,
    offScaleFontSizes: decls.filter((d) => d.prop === 'font-size' && !/^var\(--t-(\d+)\)$/.test(d.value) && d.value !== 'inherit'
      || d.prop === 'font-size' && /^var\(--t-(\d+)\)$/.test(d.value) && !SCALE.has(d.value.match(/\d+/)![0])).length,
    shadowsOutsideFloating: decls.filter((d) => d.prop === 'box-shadow' && d.value !== 'none'
      && !(d.value === 'var(--float)' && d.selector.split(',').every((s) => FLOATING.includes(s.trim())))).length,
    offScaleWeights: decls.filter((d) => d.prop === 'font-weight' && !['400', '600', '700', 'inherit'].includes(d.value)).length,
    uppercase: decls.filter((d) => d.prop === 'text-transform' && d.value === 'uppercase').length,
    gradients: decls.filter((d) => /gradient\(/.test(d.value)).length,
    unknownTokens: [...rules.matchAll(/var\((--[\w-]+)/g)].filter((m) => !defined.has(m[1])).length,
    componentColours: components.reduce((n, text) => n + (text.match(/['"`]#[0-9a-f]{3,8}['"`]/gi)?.length ?? 0), 0),
  }
}

describe('design rules (DESIGN.md)', () => {
  const now = count()
  for (const key of Object.keys(BASELINE) as (keyof typeof BASELINE)[]) {
    it(`${key} doesn't rise above ${BASELINE[key]}`, () => {
      expect(now[key]).toBeLessThanOrEqual(BASELINE[key])
    })
  }

  it('the token block defines every colour role DESIGN.md lists', () => {
    for (const t of ['--page', '--surface', '--quiet', '--line', '--ink', '--ink-2', '--action', '--on-action', '--action-tint',
      '--brand', '--earned', '--needs-you', '--watch', '--danger', '--float', '--r-small', '--r-sheet', '--r-pill']) {
      expect(tokens).toContain(`${t}:`)
    }
  })
})
