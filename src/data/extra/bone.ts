// Bone loading: short, sharp impacts that bones respond to, planned with the "Bone strength" extra or
// automatically with osteoporosis. Gentlest first. Jumps carry the 'impact' stress so they drop out
// after a spine fracture; heel drops and stomps stay (moderate impact, done holding a counter).
// Diagram coordinates follow src/lib/pose.ts: 200 × 200 frames, floor at y = 190, a flat foot's
// ankle at y = 186, angles absolute (0 down, 90 forward, 180 up, -90 back).
import type { Diagram, Prop, SidePose } from '../../lib/pose'
import type { Exercise, HeadSpec } from '../exercises'
import type { FormGuide } from '../form'

const bone = (id: string, name: string, hold: string, cue: string, extra: Partial<Exercise> = {}): Exercise =>
  ({ id, name, kind: 'bone', gear: ['bodyweight'], primary: [], secondary: [], compound: false, regions: [], hold, cue, support: true, stress: [], ...extra })

export const EX_BONE: Exercise[] = [
  bone('heel_drop', 'Heel drops', '50 drops, in sets of 10', 'Rise onto the balls of your feet, then let your heels drop to the floor with a firm thud. Hold a counter.'),
  bone('stomp', 'Stomps', '2 × 20 each foot', 'March on the spot and stamp each foot down firmly, like squashing a can. Hold a counter if you like.'),
  bone('low_hop', 'Small hops', '5 × 10, 30 s rest', 'Hop on both feet, just clearing the floor, landing softly on the balls of your feet with knees bent.', { stress: ['impact'] }),
  bone('jump_landing', 'Jumps', '5 × 10, 30 s rest', 'Dip, swing your arms and jump straight up, then land on both feet with your knees bent. Once small hops are easy.', { stress: ['impact', 'balance'], support: false }),
]

const G = 186
const stand = (x = 100, extra: Partial<SidePose> = {}): SidePose => ({ at: ['ankle', x, G], torso: 180, arm: [0, 0], leg: [0, 0], ...extra })
// A kitchen counter in front of the figure: the top at hip height.
const COUNTER: Prop[] = [{ t: 'pad', a: [110, 114], b: [194, 114] }, { t: 'line', a: [116, 118], b: [116, 190] }]
const ON_COUNTER: SidePose['arm'] = { to: [112, 108], bend: 'down' }

export const DIAGRAMS_BONE: Record<string, Diagram> = {
  // Up on the toes holding the counter, then heels down.
  heel_drop: {
    start: { at: ['ankle', 96.4, 178.5], torso: 180, arm: ON_COUNTER, leg: [0, 0, 55] },
    end: stand(96, { arm: ON_COUNTER }),
    props: COUNTER,
    labels: ['Up on your toes', 'Drop the heels'],
  },
  // One knee lifted, then that foot stamped down beside the other.
  stomp: {
    start: stand(92, { arm: ON_COUNTER, leg2: [80, 0] }),
    end: stand(92, { arm: ON_COUNTER }),
    props: COUNTER,
    labels: ['Lift a knee', 'Stamp down'],
  },
  // Knees soft, then just off the floor, toes pointed.
  low_hop: {
    start: { at: ['hip', 98, 118], torso: 172, arm: [-15, -15], leg: { to: [100, G], bend: 'front' } },
    end: { at: ['ankle', 100, 176], torso: 180, arm: [-5, -5], leg: [0, 0, 40] },
    labels: ['Knees soft', 'Small hop'],
  },
  // Dip with the arms back, then up with the arms swinging overhead.
  jump_landing: {
    start: { at: ['hip', 94, 128], torso: 150, arm: [-40, -40], leg: { to: [100, G], bend: 'front' } },
    end: { at: ['ankle', 100, 174], torso: 180, arm: [135, 135], leg: [0, 0, 40] },
    labels: ['Dip and swing', 'Jump up'],
  },
}

export const FORM_BONE: Record<string, FormGuide> = {
  heel_drop: {
    setup: ['Stand facing a kitchen counter with your hands resting on it, feet hip-width apart, in shoes or on a firm floor.'],
    execution: [
      'Rise up onto the balls of your feet.',
      'Let your heels drop to the floor so you feel a firm jolt up through your legs.',
      'Do 10, pause, and repeat until you reach about 50.',
    ],
    breathing: 'Breathe normally; out as your heels drop.',
    mistakes: ['Lowering gently, which takes away the jolt bones respond to.', 'Locking the knees hard on landing.', 'Doing it on thick carpet or a soft mat.'],
    safety: { text: 'The UK consensus on osteoporosis suggests moderate impacts like heel drops and stamping on most days, building up gradually.', sources: ['ssst_2022'] },
    easier: 'Fewer drops (start with 10 a day) or rise only a little.',
    harder: 'Rise higher, or move on to stomps and small hops.',
    stretches: [],
  },
  stomp: {
    setup: ['Stand by a counter or wall you can touch for balance, on a firm floor.'],
    execution: [
      'Lift one knee as if marching.',
      'Stamp that foot down firmly and flat, then lift the other.',
      'Do 20 stamps with each foot, rest a minute, and repeat.',
    ],
    breathing: 'Breathe steadily; don’t hold your breath.',
    mistakes: ['Placing the foot softly instead of stamping.', 'Leaning on the counter so the leg takes no weight.', 'Stamping on the heel only, which jars the knee.'],
    safety: { text: 'The UK consensus on osteoporosis suggests moderate impacts like stamping on most days, building up gradually.', sources: ['ssst_2022'] },
    easier: 'Smaller stamps, or fewer of them.',
    harder: 'Stamp harder, or add small hops.',
    stretches: [],
  },
  low_hop: {
    setup: ['Stand on a firm floor in supportive shoes, feet hip-width apart, with clear space around you and a counter nearby.'],
    execution: [
      'Bend your knees slightly and hop straight up, just clearing the floor.',
      'Land on the balls of your feet and let your knees bend to soften it.',
      'Do 10 hops, rest 30 seconds, and repeat 5 times.',
    ],
    breathing: 'Breathe out as you land.',
    mistakes: ['Landing stiff-legged.', 'Knees falling in toward each other on landing.', 'Jumping high before you’re used to it.'],
    safety: { text: 'About 50 jumps, four times a week, raised hip bone density in pooled trials. Skip jumping after a spine fracture unless a physiotherapist says otherwise.', sources: ['florence_jumps', 'ssst_2022'] },
    easier: 'Heel drops or stomps.',
    harder: 'Jumps, or hops on one leg holding a counter.',
    stretches: [],
  },
  jump_landing: {
    setup: ['Stand on a firm floor in supportive shoes, feet hip-width apart, with clear space around you.'],
    execution: [
      'Dip at the hips and knees and swing your arms back.',
      'Jump straight up, swinging your arms forward and up.',
      'Land on both feet, knees bent and over your toes, and steady yourself before the next one.',
      'Do 10, rest 30 seconds, and repeat 5 times.',
    ],
    breathing: 'Breathe out as you jump and as you land.',
    mistakes: ['Landing with straight legs.', 'Knees collapsing inward on landing.', 'Rushing the next jump before you’re steady.'],
    safety: { text: 'About 50 jumps, four times a week, raised hip bone density in pooled trials. Leave jumps out after a spine fracture or with balance problems.', sources: ['florence_jumps', 'ssst_2022'] },
    easier: 'Small hops.',
    harder: 'Jump higher, or step off a low step and land.',
    stretches: [],
  },
}

export const HEADS_BONE: Record<string, HeadSpec> = {
  heel_drop: { prime: ['gastrocnemius', 'soleus'], assist: ['foot_ankle'], stabilize: ['tibialis'], note: 'The calves lift you; the point is the jolt on landing, which travels up through the shins, thighs and hips, the bones it is meant to load.' },
  stomp: { prime: ['hip_flexors', 'glute_max'], assist: ['vastus_lateralis', 'vastus_medialis', 'foot_ankle'], stabilize: ['glute_med', 'transverse_abdominis'], note: 'Lifting the knee is light work; the firm stamp sends the impact through the leg and hip on that side.' },
  low_hop: { prime: ['gastrocnemius', 'soleus', 'vastus_lateralis', 'vastus_medialis'], assist: ['glute_max', 'foot_ankle'], stabilize: ['glute_med', 'transverse_abdominis'], note: 'Calves and thighs push off and then absorb each landing, which loads the hips and spine.' },
  jump_landing: { prime: ['glute_max', 'vastus_lateralis', 'vastus_medialis', 'gastrocnemius'], assist: ['rectus_femoris', 'soleus', 'delt_front'], stabilize: ['glute_med', 'erectors', 'transverse_abdominis'], note: 'Hips, thighs and calves drive the jump and brake the landing; the arm swing adds height.' },
}
