# Design

How Health Tracker looks, and why. Every colour, size, corner and shadow in `src/index.css` comes from
this page. `src/design.test.ts` counts anything that doesn't (raw colours below the token block, sizes off the type scale,
shadows outside floating things, other weights, capitals-only labels, gradients, unknown tokens, colours in components)
and fails when a count goes up.

## Mood

**A quiet field notebook.** Calm, exact, warm.

The app is something you check several times a day with food in one hand or a dumbbell in the other.
It should read like a well-kept notebook on warm paper: plain ruled rows, one thing written large,
small notes in the margin that say where each fact comes from. Nothing glows, bounces or begs.

### What only this app has

- **A "Why?" after a claim.** Most health advice in the app opens its evidence level and the papers it came from.
  The margin-note look (small, underlined, quiet) is the app's signature, not a pill.
- **The meal plan follows the training.** Today is a day of meals at set times; Train is a week of sessions.
  Both are timetables, so both are laid out as timetables: a time or day in a narrow left column, the thing on the right.
- **The body map.** A drawing of the muscles worked this week. It is the only big picture in the app and gets
  the page width, not a box.
- **Angle drawings** beside every angle in the form guides, drawn in ink, not colour.
- **The rest timer**: one large number you read from across the room.
- **The mark**: a pale V with a green dot on a black tile. The dot's green is the brand colour and lives only in the logo and splash.

### Logo-swap test

Before a screen is done, cover the logo and ask: could this screen belong to another app?
A stack of white rounded boxes with an icon in a coloured square in each one could. A ruled timetable on warm paper
with the next meal written large in serif, sources noted in the margin, could not. If the answer is "another app", redo it.

## Colour

Roles, not hues. Components use only these names.

| Token | Role | Light | Dark |
|---|---|---|---|
| `--page` | The page | `#F3F0E8` | `#131512` |
| `--surface` | Sheets, the tab bar, anything that sits above the page | `#FBFAF6` | `#1B1E1A` |
| `--quiet` | Quiet fill: inputs, the track of a switch or segmented control, a code sample | `#E9E5DB` | `#252923` |
| `--line` | 1px dividers and outlines | `#D9D3C6` | `#31362F` |
| `--ink` | Text | `#1C1F1B` | `#EAE7DF` |
| `--ink-2` | Supporting text: times, units, notes | `#5D6359` | `#A2A79C` |
| `--action` | The main button, links, focus ring, selected state. Nothing else. | `#1F5C3F` | `#86CBA2` |
| `--on-action` | Text and icons on `--action` | `#FFFFFF` | `#0F1B14` |
| `--action-tint` | Background of a selected chip or row | `#DDE8DF` | `#1F3328` |
| `--brand` | The logo dot and splash only | `#5CC48C` | `#5CC48C` |
| `--brand-tile` | The logo tile only | `#0A0B0A` | `#0A0B0A` |
| `--earned` | Rewards: done marks, "all done", a set logged | `#8A5D0F` | `#E2B65E` |
| `--earned-tint` | Background behind an earned mark | `#F1E5C9` | `#332914` |
| `--needs-you` | Due or missing: a nutrient you're low on, an overworked muscle, a rest that's over | `#B8322A` | `#F08A7C` |
| `--needs-you-tint` | Background behind a needs-you line | `#F6E0DC` | `#3A1F1B` |
| `--watch` | Worth a look but not urgent: borderline nutrient, a muscle to watch | `#9A5B00` | `#EDB25A` |
| `--watch-tint` | Background behind a watch line | `#F4E6CF` | `#33280F` |
| `--danger` | Destructive actions only: Delete, Remove, Reset | `#8C1D17` | `#F2A097` |

Three more live only in the token block: `--scrim` (the dimmed page behind a sheet) and `--camera`, `--camera-line`, `--camera-dim`
(the label scanner's viewfinder, which sits on a live camera picture in either theme).

**Recorded exception: the body map.** The muscle map keeps the drawing and colours it has always had: green for worked,
amber for watch, red for overworked, on warm grey. The user chose to keep it. Its shades are the `--map-*` tokens
(`--map-high`, `--map-watch`, `--map-over` and the body greys), used only by the body map and its legend.

**Recorded exception.** The deep green the app has used since the start (`#1F6F4A`) is kept as the action colour,
darkened slightly to `#1F5C3F` so white text on it is 7.9:1. The user likes it; it stays.

**Contrast** (WCAG, on `--page`). Light: ink 14.6:1, supporting ink 5.4:1, action 6.9:1, earned 5.0:1, needs-you 5.2:1,
watch 4.8:1, danger 8.0:1. Dark: ink 14.9:1, supporting ink 7.5:1, action 9.7:1, needs-you 7.5:1. All pass AA for text.

## Type

Two open-licence (SIL OFL 1.1) fonts, bundled with the app, no web requests:

- **Atkinson Hyperlegible Next** for everything you read and tap. Made by the Braille Institute for low-vision
  readers: letters that can't be mistaken for each other (1 l I, 0 O), which matters for doses, weights and grams.
- **Source Serif 4** for the one large thing on each screen, page titles and big numbers. It gives the notebook its voice.

Avoided on purpose: Inter, Plus Jakarta Sans (the old font), DM Sans, Manrope, Poppins, Space Grotesk, Geist and other defaults.

| Token | Size | Use |
|---|---|---|
| `--t-12` | 12px | Margin notes, chips, axis labels |
| `--t-14` | 14px | Supporting text, labels, list details |
| `--t-16` | 16px | Body text, buttons |
| `--t-20` | 20px | Section headings, list titles that matter |
| `--t-26` | 26px | Page titles |
| `--t-34` | 34px | The main thing on a screen (the next meal, the next session) |
| `--t-48` | 48px | Big numbers (the rest timer) |

Weights 400, 600 and 700 only. Line height 1.5 for text, 1.2 for headings. Sentence case everywhere: no capitals-only labels.
Numbers that line up use tabular figures.

## Space

`--s-4` 4px · `--s-8` 8px · `--s-12` 12px · `--s-16` 16px · `--s-24` 24px · `--s-32` 32px · `--s-48` 48px · `--s-64` 64px.

Page side margin 16px. Between sections of a page 32px. Between a heading and its content 8px. Row padding 12px top and bottom.

## Corners

| Token | Size | Use |
|---|---|---|
| none | 0 | Pages, sections, lists and rows. Most things. |
| `--r-small` | 10px | Buttons, inputs, small surfaces (a rest bar, a diagram frame) |
| `--r-sheet` | 20px | Top corners of a sheet |
| `--r-pill` | 999px | Only chips, switches and badges |

## Shadow

One: `--float`, for things that float over the page: sheets, the timer pill, the toast, the sticky shopping bar.
Nothing that sits in the page has a shadow.

## Components

- **Sections.** A page is headings and ruled lists on the page colour. No cards, and never a box inside a box.
  A section that needs separating gets a heading and space, or a 1px line.
- **Lists.** Rows with 1px `--line` dividers, 12px padding, at least 44px tall when tappable. Label on the left, value or chevron on the right.
- **Icons.** Lucide line icons, in `--ink-2` or the colour of the text beside them. Never in a tinted square or circle.
- **Main button.** Filled `--action`, `--on-action` label, 44px tall, 16px/600, `--r-small` corners. One per screen.
- **Secondary button.** Outlined in `--line` with an ink label, or text only in `--action`.
- **Destructive.** Text in `--danger`. No fill.
- **Inputs.** `--quiet` fill, no border, 44px tall, 2px `--action` focus ring.
- **Chips.** Pill, 12px/600 text, `--quiet` fill. Selected chips use `--action-tint` and `--action` text.
- **Sheets.** The app's own, not the browser's. Rise from the bottom on phones, 20px top corners,
  title at the top left and a × close button in the top right corner, `--float` shadow.
- **Empty states.** One plain sentence saying what you'll get, then one main button. No illustration.
- **"Why?"** A small underlined text link in `--action`. Its evidence opens in place as indented supporting text with a left rule.

## Layout

- **One main thing per screen, visibly larger.** Today: the next meal (serif, 34px). Train: the next session (serif, 34px).
  Everything else on the page is 20px or smaller.
- **Uneven where the content is uneven.** The meal you eat next gets a big block; the rest of the day is a compact timetable.
  The training settings are a short ruled list at the bottom, not a grid of equal tiles.
- **No icon + title + two lines tiles**, no hero gradients, no decorative bars, no glowing rings.

## Movement

- 150–200ms fades and short slides, `ease-out`, on things that change because you did something: a sheet rising,
  a page sliding in after a swipe, a row opening.
- Nothing moves on its own. No spinning rings, no pulses.
- With "reduce motion" on, everything appears without movement.

## Words

Plain, short, sentence case. No "please", no exclamation marks, no "successfully".
Say what happens: "Saved", "Log this set", "Plan my week".
