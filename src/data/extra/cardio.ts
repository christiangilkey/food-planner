import type { Diagram, Prop, SidePose } from '../../lib/pose'
import type { Exercise, HeadSpec } from '../exercises'
import type { FormGuide } from '../form'

// Cardio: steady sessions and intervals. The dose on each item is a default;
// the planner sets the real one for a Cardio or HIIT day.
const cardio = (id: string, name: string, hold: string, cue: string, extra: Partial<Exercise> = {}): Exercise => ({
  id, name, kind: 'cardio', gear: ['bodyweight'], primary: [], secondary: [], compound: false, regions: [], hold, cue, ...extra,
})

export const EX_CARDIO: Exercise[] = [
  cardio('brisk_walk', 'Brisk walk', '20–40 min, talking pace', 'Walk fast enough that you can talk but not sing.', { support: true }),
  cardio('march_in_place', 'March in place', '5–20 min, talking pace', 'Lift your knees to hip height and swing your arms.', { support: true }),
  cardio('stair_climb', 'Stair or step climbing', '10–20 min', 'Climb a flight of stairs, or step up and down on a sturdy step, at a steady rhythm.', { gear: ['box'] }),
  cardio('steady_bike', 'Cycling', '20–40 min, talking pace', 'Smooth circles at a steady rhythm, with a slight bend left in the knee at the bottom.'),
  cardio('steady_row', 'Rowing machine', '15–30 min, talking pace', 'Push with the legs, lean back a little, then pull; reverse it on the way in.'),
  cardio('jog', 'Jog or run', '20–30 min, talking pace', 'Short, light steps landing under your hips.', { stress: ['impact'] }),
  cardio('high_knees', 'High knees', '30 s fast, 30–60 s easy', 'Drive your knees up quickly and stay on the balls of your feet.', { stress: ['impact'] }),
  cardio('jumping_jacks', 'Jumping jacks', '30 s fast, 30–60 s easy', 'Jump your feet out as your arms go up, then back in.', { stress: ['impact'] }),
]

const G = 186
const stand = (x = 100, extra: Partial<SidePose> = {}): SidePose => ({ at: ['ankle', x, G], torso: 180, arm: [0, 0], leg: [0, 0], ...extra })
const benchFlat = (x1: number, x2: number, y: number): Prop[] => [
  { t: 'pad', a: [x1, y], b: [x2, y] },
  { t: 'line', a: [x1 + 10, y + 4], b: [x1 + 10, 190] },
  { t: 'line', a: [x2 - 10, y + 4], b: [x2 - 10, 190] },
]

export const DIAGRAMS_CARDIO: Record<string, Diagram> = {
  brisk_walk: {
    start: stand(100, { arm: [-25, -10], arm2: [25, 60], leg: [-15, -25], leg2: [20, 10] }),
    end: stand(100, { arm: [25, 60], arm2: [-25, -10], leg: [20, 10], leg2: [-15, -25] }),
    labels: ['Push off', 'Swap sides'],
  },
  march_in_place: {
    start: stand(100, { arm: [-20, 40], leg2: [80, 0] }),
    end: stand(100, { arm: [30, 90], leg2: [0, 0] }),
    labels: ['Knee up', 'Foot down'],
  },
  stair_climb: {
    start: { at: ['hip', 98, 118], torso: 170, arm: [6, 6], leg: { to: [128, 150], bend: 'front' }, leg2: { to: [92, G], bend: 'front' } },
    end: { at: ['ankle', 128, 150], torso: 180, arm: [0, 0], leg: [0, 0], leg2: [-15, -40] },
    props: benchFlat(108, 164, 158),
    labels: ['Foot on the step', 'Stand tall'],
  },
  steady_bike: {
    start: { at: ['hip', 84, 112], torso: 145, arm: { to: [136, 100], bend: 'back' }, leg: { to: [112, 166], bend: 'front' }, leg2: { to: [112, 140], bend: 'front' } },
    end: { at: ['hip', 84, 112], torso: 145, arm: { to: [136, 100], bend: 'back' }, leg: { to: [112, 140], bend: 'front' }, leg2: { to: [112, 166], bend: 'front' } },
    props: [
      { t: 'line', a: [74, 118], b: [96, 118] },
      { t: 'line', a: [85, 118], b: [100, 186] },
      { t: 'line', a: [138, 102], b: [132, 186] },
      { t: 'line', a: [78, 188], b: [150, 188] },
    ],
    labels: ['Push down', 'Smooth circles'],
  },
  steady_row: {
    start: { at: ['hip', 84, 158], torso: 160, arm: { to: [142, 124], bend: 'back' }, leg: { to: [132, 172], bend: 'front' } },
    end: { at: ['hip', 62, 158], torso: 195, arm: { to: [72, 126], bend: 'back' }, leg: { to: [132, 172], bend: 'front' } },
    props: [
      { t: 'line', a: [34, 168], b: [150, 178] },
      { t: 'line', a: [148, 120], b: [148, 188] },
    ],
    labels: ['Push with the legs', 'Lean back, pull'],
  },
  jog: {
    start: stand(100, { torso: 175, arm: [-30, 50], arm2: [30, 110], leg: [-10, -20], leg2: [45, -10] }),
    end: stand(100, { torso: 175, arm: [30, 110], arm2: [-30, 50], leg: [25, -5], leg2: [-25, -70] }),
    labels: ['Land under the hip', 'Drive through'],
  },
  high_knees: {
    start: stand(100, { arm: [-30, 60], arm2: [40, 120], leg2: [95, 0] }),
    end: stand(100, { arm: [40, 120], arm2: [-30, 60], leg2: [10, -30] }),
    labels: ['Knee to hip height', 'Quick switch'],
  },
  jumping_jacks: {
    start: stand(100, { arm: [10, 10] }),
    end: stand(100, { arm: [170, 175] }),
    labels: ['Feet in', 'Feet out, arms up'],
  },
}

const CARDIO_SAFETY = {
  text: 'Regular moderate cardio is linked to a lower risk of early death, and fitter people live longer at every level measured.',
  sources: ['who_activity', 'mandsager_fitness'] as const,
}
const HIIT_SAFETY = {
  text: 'Hard intervals raise fitness (VO2max) faster than steady moderate work. If you have a heart condition, get your doctor’s clearance before hard intervals.',
  sources: ['helgerud_hiit', 'weston_hiit'] as const,
}

export const FORM_CARDIO: Record<string, FormGuide> = {
  brisk_walk: {
    setup: ['Wear comfortable shoes and pick a flat, safe route or a treadmill.'],
    execution: [
      'Start at an easy pace for 3–5 minutes.',
      'Speed up until you breathe harder but can still talk in full sentences.',
      'Swing your arms from the shoulders and land softly on your heel, rolling through to the toes.',
      'Slow down for the last 3 minutes.',
    ],
    breathing: 'Breathe naturally; you should be able to talk but not sing.',
    mistakes: ['Strolling so slowly your breathing doesn’t change.', 'Looking down at your feet the whole time.', 'Taking very long steps that land far in front of you.'],
    safety: { text: CARDIO_SAFETY.text, sources: [...CARDIO_SAFETY.sources] },
    easier: 'Walk more slowly, or split it into two or three 10-minute walks.',
    harder: 'Walk uphill, use a treadmill incline, or add 1-minute fast bursts.',
    stretches: [],
  },
  march_in_place: {
    setup: ['Stand next to a counter or sturdy chair if you want something to hold.'],
    execution: [
      'Lift one knee toward hip height, then put the foot down and lift the other.',
      'Swing the opposite arm forward with each knee.',
      'Keep a steady rhythm you could hold for several minutes.',
    ],
    breathing: 'Breathe steadily; you should be able to talk.',
    mistakes: ['Leaning back as the knee comes up.', 'Stamping the feet down hard.'],
    safety: { text: CARDIO_SAFETY.text, sources: [...CARDIO_SAFETY.sources] },
    easier: 'Lift your knees lower and hold the counter.',
    harder: 'March faster, lift higher, or pump your arms overhead.',
    stretches: [],
  },
  stair_climb: {
    setup: ['Use stairs with a handrail, or a sturdy step that can’t slide, 15–25 cm high.'],
    execution: [
      'Put your whole foot on the step and stand up tall through that leg.',
      'Step down with control and switch the leading leg every minute.',
      'Keep a steady rhythm; hold the rail whenever you need to.',
    ],
    breathing: 'Breathe steadily; on harder bursts it’s fine to breathe hard.',
    mistakes: ['Only the toes on the step, with the heel hanging off.', 'Pushing off the back foot instead of standing up through the front leg.', 'Letting the knee fall inward.'],
    safety: { text: CARDIO_SAFETY.text, sources: [...CARDIO_SAFETY.sources] },
    easier: 'Use a lower step and go more slowly.',
    harder: 'Use a higher step, go faster, or take two stairs at a time.',
    stretches: [],
  },
  steady_bike: {
    setup: ['Set the saddle so your knee keeps a slight bend when the pedal is at the bottom.', 'Set the handlebars so you can reach them without rounding your back.'],
    execution: [
      'Pedal easily for 3–5 minutes.',
      'Add resistance or speed until you breathe harder but can still talk.',
      'Keep your pedal strokes smooth and your shoulders relaxed.',
      'Ease off for the last 3 minutes.',
    ],
    breathing: 'Breathe steadily; you should be able to talk but not sing.',
    mistakes: ['A saddle so low that your knees stay very bent.', 'Rocking your hips because the saddle is too high.', 'Gripping the handlebars and leaning your weight on them.'],
    safety: { text: CARDIO_SAFETY.text, sources: [...CARDIO_SAFETY.sources] },
    easier: 'Lower the resistance, or use a seated bike with a backrest.',
    harder: 'Add resistance, ride hills, or ride for longer.',
    stretches: [],
  },
  steady_row: {
    setup: ['Strap your feet in with the strap across the widest part of the foot.', 'Start with a light to middle resistance setting.'],
    execution: [
      'Start with your knees bent, arms straight and back long.',
      'Push with your legs first, then lean back slightly, then pull the handle to your lower ribs.',
      'Reverse it: arms out, lean forward, then bend your knees.',
      'Take about twice as long coming in as pushing out.',
    ],
    breathing: 'Breathe out as you push and in as you slide forward.',
    mistakes: ['Pulling with your arms before your legs have pushed.', 'Rounding your lower back at the front.', 'Rushing forward between strokes.'],
    safety: { text: CARDIO_SAFETY.text, sources: [...CARDIO_SAFETY.sources] },
    easier: 'Row for 5 minutes at a time with short breaks.',
    harder: 'Push harder with your legs each stroke, or row for longer.',
    stretches: [],
  },
  jog: {
    setup: ['Wear running shoes and pick a flat path, track or treadmill.'],
    execution: [
      'Walk briskly for 3–5 minutes first.',
      'Jog with short, quick steps that land under your hips.',
      'Keep the pace at a level where you could still speak in short sentences.',
      'Walk for the last 3–5 minutes.',
    ],
    breathing: 'Find a steady rhythm, for example in for 2–3 steps and out for 2–3 steps.',
    mistakes: ['Starting too fast and having to stop.', 'Over-striding so the heel lands far ahead of you.', 'Adding more than about 10% distance a week.'],
    safety: { text: CARDIO_SAFETY.text, sources: [...CARDIO_SAFETY.sources] },
    easier: 'Alternate 1 minute jogging with 1–2 minutes walking.',
    harder: 'Run longer, add hills, or use it for intervals.',
    stretches: [],
  },
  high_knees: {
    setup: ['Clear a space and stand on a non-slip floor.'],
    execution: [
      'Run on the spot, driving each knee up to hip height.',
      'Pump your arms and stay light on the balls of your feet.',
      'Go hard for the work time, then march easily for the rest time.',
    ],
    breathing: 'Breathe hard and fast during the work; slow it down while you rest.',
    mistakes: ['Leaning back to get the knees up.', 'Landing flat-footed and heavy.'],
    safety: { text: HIIT_SAFETY.text, sources: [...HIIT_SAFETY.sources] },
    easier: 'March fast with high knees and no jump.',
    harder: 'Lengthen the work time or shorten the rest.',
    stretches: [],
  },
  jumping_jacks: {
    setup: ['Clear a space and stand on a non-slip floor.'],
    execution: [
      'Jump your feet out wider than your hips as your arms sweep overhead.',
      'Jump back in as your arms come down.',
      'Keep a quick, even rhythm for the work time, then march easily to recover.',
    ],
    breathing: 'Breathe hard and fast during the work; slow it down while you rest.',
    mistakes: ['Landing stiff-legged instead of with soft knees.', 'Arms only halfway up.'],
    safety: { text: HIIT_SAFETY.text, sources: [...HIIT_SAFETY.sources] },
    easier: 'Step one foot out at a time instead of jumping.',
    harder: 'Go faster or add a squat as your feet land wide.',
    stretches: [],
  },
}

const LEGS = ['glute_max', 'vastus_lateralis', 'vastus_medialis'] as const
export const HEADS_CARDIO: Record<string, HeadSpec> = {
  brisk_walk: { prime: ['glute_max', 'soleus', 'gastrocnemius'], assist: ['biceps_femoris', 'hip_flexors', 'tibialis'], stabilize: ['glute_med', 'transverse_abdominis'], note: 'The real target is your heart and lungs; the legs just keep you moving.' },
  march_in_place: { prime: ['hip_flexors', 'glute_max'], assist: ['rectus_femoris', 'soleus'], stabilize: ['glute_med', 'foot_ankle', 'transverse_abdominis'], note: 'The front of the hip lifts each knee while the standing hip keeps you level.' },
  stair_climb: { prime: [...LEGS], assist: ['soleus', 'gastrocnemius', 'biceps_femoris'], stabilize: ['glute_med', 'foot_ankle'], note: 'Every step is a small single-leg squat, so the thighs and buttocks work hard.' },
  steady_bike: { prime: [...LEGS], assist: ['biceps_femoris', 'soleus', 'gastrocnemius', 'hip_flexors'], stabilize: ['transverse_abdominis'], note: 'The thighs and buttocks push the pedals, with little impact on the joints.' },
  steady_row: { prime: [...LEGS], assist: ['lats', 'biceps_femoris', 'biceps_long'], stabilize: ['transverse_abdominis', 'erectors'], note: 'The legs do most of the work; the back and arms finish each stroke.' },
  jog: { prime: ['gastrocnemius', 'soleus', 'glute_max'], assist: ['vastus_lateralis', 'hip_flexors', 'biceps_femoris'], stabilize: ['glute_med', 'foot_ankle', 'obliques'], note: 'The calves soak up each landing and push you on, with the buttocks driving the hips.' },
  high_knees: { prime: ['hip_flexors', 'rectus_femoris'], assist: ['gastrocnemius', 'soleus', 'glute_max'], stabilize: ['transverse_abdominis', 'obliques', 'foot_ankle'], note: 'The front of the hips lifts the knees fast; your heart rate climbs quickly.' },
  jumping_jacks: { prime: ['gastrocnemius', 'soleus'], assist: ['glute_med', 'adductors', 'delt_front'], stabilize: ['transverse_abdominis', 'foot_ankle'], note: 'The calves bounce you while the sides of the hips open and close the legs.' },
}
