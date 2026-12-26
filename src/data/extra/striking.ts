import type { Diagram, FrontPose, Limb, Prop, SidePose } from '../../lib/pose'
import type { Exercise, HeadSpec } from '../exercises'
import type { FormGuide } from '../form'

// Boxing and Muay Thai: punches, kicks, throws and jumps, plus two lifts the trials used.
// The dose on each item is a default; lib/striking.ts sets the real one for a Boxing or Muay Thai day.
const power = (id: string, name: string, family: NonNullable<Exercise['family']>, gear: Exercise['gear'], hold: string, cue: string, extra: Partial<Exercise> = {}): Exercise => ({
  id, name, kind: 'power', family, gear, primary: [], secondary: [], compound: false, regions: [], hold, cue, ...extra,
})

export const EX_STRIKING: Exercise[] = [
  // ── Punches ──
  power('shadow_box', 'Shadowboxing', 'punch', ['bodyweight'], '3 × 2–3 min', 'Punch the air with good form: hands back to your chin, hips and back foot turning with each punch.', { support: true }),
  power('bag_punch', 'Heavy-bag punches', 'punch', ['punching_bag'], '3 × 2–3 min', 'Push off the back foot, turn the hips, and land with a straight wrist on your first two knuckles.', { stress: ['wrist_load'] }),
  power('band_punch', 'Band-resisted punch', 'punch', ['band'], '3 × 8 fast, each hand', 'Band anchored behind you at chest height; punch as fast as you can, then return with control.'),
  power('iso_punch', 'Wall punch hold', 'punch', ['bodyweight'], '3 × 30 s each hand', 'In your stance, press your fist or palm into a wall as if finishing a punch, and push from the back foot.'),
  // ── Throws ──
  power('mb_punch_throw', 'Medicine-ball punch throw', 'throw', ['medicine_ball'], '3 × 8 each side, 2–4 kg', 'From your stance, throw the ball from your chest straight at a wall, driving off the back foot.'),
  power('mb_side_throw', 'Rotational medicine-ball throw', 'throw', ['medicine_ball'], '3 × 8 each side, 2–4 kg', 'Side-on to a wall, load the back hip, then turn the hips first and throw the ball across your body.', { stress: ['spine_twist'] }),
  // ── Jumps ──
  power('broad_jump', 'Broad jump', 'jump', ['bodyweight'], '3 × 5', 'Swing your arms, jump as far forward as you can, and land softly with bent knees.', { stress: ['impact'] }),
  power('lateral_bound', 'Side bound', 'jump', ['bodyweight'], '3 × 5 each side', 'Push off one leg, leap sideways and land softly on the other; hold the landing for a second.', { stress: ['impact', 'balance'] }),
  power('split_jump', 'Split-squat jump', 'jump', ['bodyweight'], '3 × 5 each side', 'From a shallow lunge, jump straight up, switch legs in the air and land softly.', { stress: ['impact', 'deep_knee', 'balance'] }),
  // ── Kicks ──
  power('shadow_kick', 'Roundhouse kicks in the air', 'kick', ['bodyweight'], '3 × 6 each leg', 'Step out, turn on the ball of the standing foot, and swing the hip through before the shin.', { stress: ['balance'] }),
  power('bag_kick', 'Roundhouse kicks on the bag', 'kick', ['punching_bag'], '3 × 6 each leg', 'Turn the standing foot, swing the hip over, and land with the lower shin, not the foot.', { stress: ['balance', 'impact'] }),
  power('band_kick', 'Band-resisted roundhouse kick', 'kick', ['band'], '3 × 6 each leg', 'Band from your ankle to a low anchor behind you; kick at full speed with your normal form.', { stress: ['balance'] }),
  power('teep', 'Push kick (teep)', 'kick', ['bodyweight'], '3 × 6 each leg', 'Lift the knee high, then drive the ball of the foot straight out with the hips.', { stress: ['balance'] }),
]

/** Lifts the striking sessions use that the app didn't have. They work as normal lifts too. */
export const LIFTS_STRIKING: Record<'shoulders' | 'quads' | 'abs', Exercise> = {
  shoulders: {
    id: 'landmine_punch', name: 'Landmine punch', gear: ['barbell', 'landmine'], primary: ['shoulders'], secondary: ['chest', 'triceps'], compound: true, unilateral: true, addOnOnly: true,
    cue: 'From a boxing stance, drive off the back foot, turn the hips and punch the end of the bar up and forward, fast.',
  },
  quads: {
    id: 'lateral_lunge', name: 'Side lunge', gear: [['dumbbell', 'kettlebell']], primary: ['quads', 'glutes'], secondary: [], compound: true, unilateral: true, addOnOnly: true, stress: ['deep_knee', 'balance'],
    cue: 'Hold a weight at your chest, step wide to the side, sit back over that foot, then push off hard to return.',
  },
  abs: {
    id: 'copenhagen', name: 'Copenhagen side plank', gear: ['bench'], primary: ['abs'], secondary: ['glutes'], compound: false, isometric: true, unilateral: true, stress: ['floor'], addOnOnly: true,
    cue: 'Side plank with the top leg resting on a bench; press that leg down to hold your hips up. Works the inner thigh.',
  },
}

const G = 186
/** Boxing stance facing right: `leg` is the front leg, `leg2` the back leg with its heel up. */
const stance = (arm: Limb, arm2: Limb, x: Partial<SidePose> = {}): SidePose => ({
  at: ['hip', 88, 117], torso: 174, arm, arm2, leg: { to: [110, G], bend: 'front' }, leg2: { to: [64, 182], bend: 'front', foot: 70 }, ...x,
})
const GUARD: Limb = [25, 160]
const PUNCH: Limb = [94, 91]
const guard = stance(GUARD, [10, 150])
const punch = stance(PUNCH, [20, 155], { torso: 166 })
/** Kicking stance: the kicking leg is `leg`, set back; the standing leg is `leg2`. */
const kickStance: SidePose = { at: ['hip', 82, 116], torso: 176, arm: GUARD, arm2: [10, 150], leg: { to: [58, 182], bend: 'front', foot: 70 }, leg2: { to: [102, G], bend: 'front' } }
const kick: SidePose = { at: ['ankle2', 80, G], torso: 202, arm: [-35, -15], arm2: [35, 155], leg: [100, 94, 130], leg2: [4, -2] }
const bag = (x: number, bottom: number): Prop[] => [
  { t: 'line', a: [x, 4], b: [x, 24] },
  { t: 'pad', a: [x, 34], b: [x, bottom], w: 26 },
]
const wall = (x: number): Prop => ({ t: 'line', a: [x, 20], b: [x, 188] })
const PIVOT: [number, number] = [196, 188]
const sideOn = (arm: [number, number], arm2: [number, number], leg: [number, number], leg2: [number, number]): FrontPose => ({ view: 'front', at: ['ankle', 118, G], arm, arm2, leg, leg2 })

export const DIAGRAMS_STRIKING: Record<string, Diagram> = {
  shadow_box: { start: guard, end: punch, labels: ['Hands at your chin', 'Hips turn, arm follows'] },
  bag_punch: { start: guard, end: punch, props: bag(160, 130), labels: ['Hands at your chin', 'Drive off the back foot'] },
  band_punch: {
    start: guard, end: punch,
    props: [wall(10), { t: 'band', from: [12, 92], to: 'hand' }],
    labels: ['Band behind you', 'Punch fast'],
  },
  iso_punch: {
    start: stance({ to: [138, 74], bend: 'down' }, [20, 155], { torso: 166 }),
    props: [wall(142)],
    labels: ['Push hard and hold'],
  },
  mb_punch_throw: {
    start: stance({ to: [112, 82], bend: 'down' }, { to: [112, 84], bend: 'down' }),
    end: stance([92, 90], [88, 92], { torso: 164 }),
    props: [wall(192)],
    startProps: [{ t: 'roller', at: ['hand', 4, 0], r: 8 }],
    endProps: [{ t: 'roller', at: [172, 70], r: 8 }],
    labels: ['Ball at your chest', 'Throw off the back foot'],
  },
  mb_side_throw: {
    start: sideOn([-55, -50], [-40, -60], [8, 2], [-20, -4]),
    end: sideOn([85, 88], [55, 80], [16, 2], [-12, -8]),
    props: [wall(192)],
    startProps: [{ t: 'roller', at: ['hand2', 2, 2], r: 8 }],
    endProps: [{ t: 'roller', at: [178, 92], r: 8 }],
    labels: ['Load the back hip', 'Hips turn, then throw'],
  },
  broad_jump: {
    start: { at: ['ankle', 52, G], torso: 140, arm: [-50, -40], leg: [50, -30] },
    end: { at: ['ankle', 138, G], torso: 145, arm: [15, 45], leg: [58, -35] },
    labels: ['Load, arms back', 'Land softly'],
  },
  lateral_bound: {
    start: { view: 'front', at: ['ankle2', 60, G], arm: [30, 40], arm2: [-40, -20], leg: [25, -40], leg2: [-6, 4] },
    end: { view: 'front', at: ['ankle', 140, G], arm: [40, 20], arm2: [-30, -40], leg: [6, -4], leg2: [-25, 40] },
    labels: ['Push off one leg', 'Stick the landing'],
  },
  split_jump: {
    start: { at: ['hip', 96, 138], torso: 176, arm: [30, 110], arm2: [-20, 50], leg: { to: [130, G], bend: 'front' }, leg2: { to: [62, 180], bend: 'front', foot: 45 } },
    end: { at: ['hip', 96, 94], torso: 180, arm: [150, 160], arm2: [140, 165], leg: [-15, -25, 60], leg2: [22, 0, 60] },
    labels: ['Shallow lunge', 'Jump and switch legs'],
  },
  shadow_kick: { start: kickStance, end: kick, labels: ['Step and turn the foot', 'Hip first, then shin'] },
  bag_kick: { start: kickStance, end: kick, props: bag(160, 150), labels: ['Step and turn the foot', 'Land with the shin'] },
  band_kick: {
    start: kickStance, end: kick,
    props: [{ t: 'line', a: [10, 150], b: [10, 188] }, { t: 'band', from: [12, 180], to: 'ankle' }],
    labels: ['Band low behind you', 'Kick at full speed'],
  },
  teep: {
    start: { at: ['ankle2', 76, G], torso: 182, arm: GUARD, arm2: [10, 150], leg: [118, 10, 80], leg2: [3, -2] },
    end: { at: ['ankle2', 76, G], torso: 198, arm: [-10, 60], arm2: [35, 150], leg: [94, 90, 172], leg2: [3, -2] },
    labels: ['Knee high', 'Push with the hips'],
  },
  landmine_punch: {
    start: { at: ['hip', 84, 117], torso: 168, arm: { to: [106, 78], bend: 'down' }, arm2: GUARD, leg: { to: [106, G], bend: 'front' }, leg2: { to: [60, 182], bend: 'front', foot: 70 } },
    end: { at: ['hip', 90, 117], torso: 162, arm: { to: [140, 46], bend: 'down' }, arm2: [10, 140], leg: { to: [110, G], bend: 'front' }, leg2: { to: [62, 182], bend: 'front', foot: 60 } },
    props: [{ t: 'line', a: PIVOT, b: 'hand' }, { t: 'bar', at: PIVOT }],
    labels: ['Bar at your shoulder', 'Punch up and forward'],
  },
  lateral_lunge: {
    start: { view: 'front', at: ['ankle', 112, G], arm: [25, -155], arm2: [-25, 155], leg: [4, 0] },
    end: { view: 'front', at: ['ankle2', 56, G], bend: 0.86, arm: [25, -155], arm2: [-25, 155], leg: [48, -12], leg2: [-35, -35] },
    props: [{ t: 'db', at: ['neck', 0, 22], angle: 0 }],
    labels: ['Weight at your chest', 'Sit over one foot'],
  },
  copenhagen: {
    start: { at: ['shoulder', 142, 158], torso: 84, arm: [0, 90], arm2: [180, 180], leg: [-96, -96, 90], leg2: [-74, -76, 90] },
    props: [{ t: 'pad', a: [16, 157], b: [52, 157] }, { t: 'line', a: [22, 161], b: [22, 190] }, { t: 'line', a: [46, 161], b: [46, 190] }],
    labels: ['Top leg on the bench, hold'],
  },
}

const HANDS = { text: 'Hand and wrist injuries are common in boxing, in training as well as in fights. Wear wraps and bag gloves, and keep your wrist straight.', sources: ['loosemore_hands'] as const }
const KNEE = { text: 'Hard kicks twist the knee of the standing leg if the foot stays planted, so turn on the ball of that foot. Landing with the shin spares the small bones of the foot.', sources: ['razm_kicks'] as const }

export const FORM_STRIKING: Record<string, FormGuide> = {
  shadow_box: {
    setup: ['Stand with your feet shoulder-width apart, one foot ahead, knees soft, back heel up.', 'Hold your hands at your chin with your elbows in.'],
    execution: [
      'Punch from the floor up: push off the back foot, turn the hips, then let the arm go.',
      'Breathe out sharply with each punch.',
      'Bring the hand straight back to your chin.',
      'Move your feet between punches and stay balanced.',
    ],
    breathing: 'A short breath out with every punch; never hold it.',
    mistakes: ['Punching with the arm only.', 'Dropping the other hand.', 'Locking the elbow hard at the end of the punch.'],
    easier: 'Go slowly, or punch from a chair to practise the turn.',
    harder: 'Put in short bursts at full speed.',
    stretches: ['cross_body_shoulder'],
  },
  bag_punch: {
    setup: ['Wrap your hands and wear bag gloves.', 'Stand where your straight punch just reaches the bag.'],
    execution: [
      'Push off the back foot and turn the hips into the punch.',
      'Land with a straight wrist on your first two knuckles.',
      'Snap the hand back to your chin.',
      'Reset your feet before the next hard one.',
    ],
    breathing: 'A short breath out with every punch.',
    mistakes: ['Bending the wrist as you land.', 'Pushing the bag instead of snapping the punch.', 'Standing so close that your arms stay bent.'],
    safety: { text: HANDS.text, sources: [...HANDS.sources] },
    easier: 'Hit at half power and think about your form.',
    harder: 'Do 3-second all-out bursts with short rests.',
    stretches: ['cross_body_shoulder', 'doorway_pec_mid'],
  },
  band_punch: {
    setup: ['Anchor the band behind you at chest height.', 'Hold the end in your punching hand and step out until it’s just tight.'],
    execution: ['Drive off the back foot and turn the hips.', 'Punch as fast as you can.', 'Return slowly, keeping your elbow in.', 'Finish one hand, then switch.'],
    breathing: 'Out as you punch, in on the way back.',
    mistakes: ['A band so strong that it slows you or changes your form.', 'Letting the band yank your arm back.'],
    easier: 'Use a lighter band or stand nearer the anchor.',
    harder: 'Step further out, or follow each set with a few fast punches without the band.',
    stretches: ['cross_body_shoulder'],
  },
  iso_punch: {
    setup: ['Stand in your stance in front of a solid wall.', 'Put your fist or palm on it at chin height, elbow slightly bent.'],
    execution: ['Press into the wall from your back foot, through your hips and shoulder.', 'Build up to a hard push over a couple of seconds.', 'Hold it with your wrist straight, then switch hands.'],
    breathing: 'Keep breathing in short breaths; don’t hold it.',
    mistakes: ['Pushing with the arm only.', 'Bending the wrist.', 'Holding your breath.'],
    easier: 'Push with an open palm at half effort.',
    harder: 'Push harder, or bend your knees more.',
    stretches: ['cross_body_shoulder'],
  },
  mb_punch_throw: {
    setup: ['Stand in your stance facing a solid wall, two or three steps away.', 'Hold the ball at your chest with your punching hand behind it.'],
    execution: ['Load your back leg.', 'Push off it, turn the hips and throw the ball straight at the wall.', 'Let the back foot step through if it wants to.', 'Pick up the ball, reset, and throw again at full effort.'],
    breathing: 'Breathe out sharply as you throw.',
    mistakes: ['A ball so heavy that the throw is slow.', 'Throwing with the arms only.', 'Rushing the reps so they get weaker.'],
    easier: 'Use a 1–2 kg ball.',
    harder: 'Add a quick step into the throw.',
    stretches: ['doorway_pec_mid', 'cross_body_shoulder'],
  },
  mb_side_throw: {
    setup: ['Stand side-on to a solid wall, an arm and a half away.', 'Hold the ball at hip height on the side away from the wall.'],
    execution: ['Sit into the hip that’s further from the wall.', 'Turn your hips toward the wall first, then your chest, then your arms.', 'Throw the ball into the wall as hard as you can.', 'Catch it or pick it up, and reset.'],
    breathing: 'Breathe out sharply as you throw.',
    mistakes: ['Turning only the shoulders with the hips still.', 'Keeping the back foot flat so the hips can’t turn.', 'A ball that’s too heavy to throw fast.'],
    easier: 'Use a 1–2 kg ball and throw at half speed.',
    harder: 'Add a side step before the throw.',
    stretches: ['childs_pose', 'figure4_glute'],
  },
  broad_jump: {
    setup: ['Stand with your feet hip-width apart on a non-slip floor with space ahead.'],
    execution: ['Swing your arms back and sit your hips back.', 'Swing the arms forward and jump as far as you can.', 'Land on both feet with bent knees, and hold it for a second.', 'Walk back and rest before the next one.'],
    breathing: 'Breathe out as you jump.',
    mistakes: ['Landing with straight knees.', 'Letting the knees fall inward.', 'Rushing the reps so the jumps get shorter.'],
    easier: 'Jump half as far and think about a soft landing.',
    harder: 'Do two jumps in a row, with as little time on the floor as you can.',
    stretches: ['quad_side_lying', 'calf_wall_straight'],
  },
  lateral_bound: {
    setup: ['Stand on one leg with a soft knee and space to that side.'],
    execution: ['Sit into the hip of the standing leg.', 'Push hard off that leg and leap sideways.', 'Land softly on the other leg and hold it for a second.', 'Leap back the other way.'],
    breathing: 'Breathe out as you push off.',
    mistakes: ['The knee falling inward as you land.', 'Bouncing out of the landing before you’re steady.'],
    easier: 'Make the leaps small, or touch the other foot down as you land.',
    harder: 'Go further, or leap straight back without the pause.',
    stretches: ['figure4_glute', 'quad_side_lying'],
  },
  split_jump: {
    setup: ['Stand in a split stance with both knees slightly bent.'],
    execution: ['Dip into a shallow lunge.', 'Jump straight up and switch your legs in the air.', 'Land softly on both feet in a lunge.', 'Get steady, then go again.'],
    breathing: 'Breathe out as you jump.',
    mistakes: ['Dropping so deep that you can’t jump well.', 'Landing hard on a straight leg.', 'The front knee falling inward.'],
    easier: 'Jump without switching legs, or do quick step-back lunges.',
    harder: 'Jump higher, or spend less time on the floor.',
    stretches: ['hip_flexor_kneeling', 'quad_side_lying'],
  },
  shadow_kick: {
    setup: ['Stand in your stance with your hands up and space all around.', 'Do 10 easy leg swings each way first.'],
    execution: ['Step the front foot slightly out and turn its toes outward.', 'Rise onto the ball of that foot and swing the back hip forward.', 'Let the leg follow, turning the hip over so the shin travels sideways.', 'Bring the foot back to your stance.'],
    breathing: 'Breathe out sharply as you kick.',
    mistakes: ['Keeping the standing foot flat and pointing forward.', 'Kicking from the knee without turning the hip.', 'Dropping both hands.'],
    safety: { text: KNEE.text, sources: [...KNEE.sources] },
    easier: 'Kick at knee height, or hold a wall and practise the hip turn.',
    harder: 'Kick at full speed, or a little higher with the same form.',
    stretches: ['hip_flexor_kneeling', 'figure4_glute'],
  },
  bag_kick: {
    setup: ['Stand a step back from the bag with your hands up.', 'Do a few easy kicks in the air first.'],
    execution: ['Step out and turn the standing foot.', 'Swing the hip through, then the shin.', 'Land with the lower half of the shin.', 'Put the foot back down in your stance before the next kick.'],
    breathing: 'Breathe out sharply as you land.',
    mistakes: ['Landing with the top of the foot.', 'Keeping the standing foot planted.', 'Going all out before your shins are used to it.'],
    safety: { text: KNEE.text, sources: [...KNEE.sources] },
    easier: 'Kick at half power, low on the bag, and wear shin guards.',
    harder: 'Kick at full speed with full rest between kicks.',
    stretches: ['hip_flexor_kneeling', 'figure4_glute'],
  },
  band_kick: {
    setup: ['Loop a light band around the ankle of your back leg.', 'Anchor the other end low behind you and step out until it’s just tight.', 'Check that the anchor can’t slip.'],
    execution: ['Step and turn the standing foot as usual.', 'Kick as fast as you can, in the air or into a bag or pad.', 'Put the foot down with control.', 'Rest up to 30 seconds and kick again.'],
    breathing: 'Breathe out sharply as you kick.',
    mistakes: ['A band so strong that your form changes.', 'Rushing, so the kicks get slower.', 'Letting the band pull you off balance.'],
    safety: { text: KNEE.text, sources: [...KNEE.sources] },
    easier: 'Use a lighter band, or kick lower.',
    harder: 'Add a second light band after about four weeks.',
    stretches: ['hip_flexor_kneeling', 'hamstring_supine'],
  },
  teep: {
    setup: ['Stand in your stance with your hands up.'],
    execution: ['Lift one knee high in front of you.', 'Push your hips forward and drive the ball of the foot straight out.', 'Pull the knee back before you put the foot down.'],
    breathing: 'Breathe out as you push.',
    mistakes: ['Swinging a straight leg up instead of pushing out.', 'Leaning so far back that you lose your balance.', 'Dropping your hands.'],
    easier: 'Push slowly against a wall or bag.',
    harder: 'Push into a bag and drive it straight back.',
    stretches: ['hip_flexor_kneeling', 'hamstring_supine'],
  },
  landmine_punch: {
    setup: ['Put the bar end in a landmine or wedge it into a corner.', 'Stand in your stance with the other end at the front of your shoulder.'],
    execution: ['Dip slightly into the back leg.', 'Drive off the back foot, turn the hips and punch the bar up and forward, fast.', 'Bring it back to your shoulder with control.', 'Finish one side, then switch.'],
    breathing: 'Breathe out as you punch, in on the way back.',
    mistakes: ['Pressing with the arm while the hips stay still.', 'So much weight that the bar moves slowly.', 'Leaning back at the top.'],
    easier: 'Use the empty bar.',
    harder: 'Add a little weight, as long as the bar still moves fast.',
    stretches: ['cross_body_shoulder', 'overhead_triceps'],
  },
  lateral_lunge: {
    setup: ['Stand tall with a dumbbell or kettlebell held at your chest.'],
    execution: ['Step wide to one side with your toes forward.', 'Sit your hips back over that foot while the other leg stays straight.', 'Push hard off that foot to come back to standing.'],
    breathing: 'Breathe in as you step, out as you push back.',
    mistakes: ['The knee falling inside the foot.', 'Rounding your back to get lower.', 'Lifting the heel.'],
    easier: 'Use no weight and a smaller step.',
    harder: 'Use a heavier weight, or push back faster.',
    stretches: ['figure4_glute', 'quad_side_lying'],
  },
  copenhagen: {
    setup: ['Lie on your side with your elbow under your shoulder.', 'Rest the inside of your top knee or shin on a bench.'],
    execution: ['Press the top leg down into the bench and lift your hips.', 'Hold a straight line from head to feet.', 'Lower with control, then switch sides.'],
    breathing: 'Breathe steadily; don’t hold it.',
    mistakes: ['Hips sagging toward the floor.', 'Starting with the foot on the bench before the knee version feels easy.'],
    safety: { text: 'Expect sore inner thighs at first, so start with short holds. In young taekwondo athletes, 8 weeks of this exercise made the inner thighs stronger.', sources: ['unuvar_copenhagen'] },
    easier: 'Rest your knee, not your shin, on the bench and keep the bottom foot on the floor.',
    harder: 'Rest your foot on the bench, or hold for longer.',
    stretches: ['figure4_glute', 'childs_pose'],
  },
}

export const HEADS_STRIKING: Record<string, HeadSpec> = {
  shadow_box: { prime: ['delt_front', 'obliques'], assist: ['serratus', 'triceps_lateral', 'gastrocnemius', 'glute_max'], stabilize: ['rotator_cuff', 'transverse_abdominis'], note: 'The legs and hips start each punch; the shoulders tire first from holding your hands up.' },
  bag_punch: { prime: ['delt_front', 'obliques'], assist: ['serratus', 'pec_mid', 'triceps_lateral', 'glute_max', 'vastus_lateralis'], stabilize: ['rotator_cuff', 'forearms', 'transverse_abdominis'], note: 'Most of the force comes from the back leg and the turn of the hips. The forearm keeps the wrist straight.' },
  band_punch: { prime: ['delt_front', 'pec_mid'], assist: ['serratus', 'triceps_lateral', 'obliques'], stabilize: ['rotator_cuff', 'transverse_abdominis'] },
  iso_punch: { prime: ['delt_front', 'triceps_lateral'], assist: ['serratus', 'pec_mid', 'vastus_lateralis', 'glute_max'], stabilize: ['obliques', 'transverse_abdominis', 'rotator_cuff'], note: 'Teaches your body to go stiff from foot to fist at the moment a punch lands.' },
  mb_punch_throw: { prime: ['pec_mid', 'delt_front'], assist: ['triceps_lateral', 'glute_max', 'vastus_lateralis', 'obliques'], stabilize: ['transverse_abdominis'] },
  mb_side_throw: { prime: ['obliques', 'glute_max'], assist: ['delt_rear', 'pec_mid', 'adductors', 'vastus_lateralis'], stabilize: ['transverse_abdominis', 'erectors'], note: 'The same hip turn as a hook.' },
  broad_jump: { prime: ['glute_max', 'vastus_lateralis'], assist: ['biceps_femoris', 'gastrocnemius', 'soleus', 'vastus_medialis'], stabilize: ['transverse_abdominis', 'foot_ankle'] },
  lateral_bound: { prime: ['glute_max', 'glute_med'], assist: ['vastus_lateralis', 'adductors', 'gastrocnemius'], stabilize: ['foot_ankle', 'obliques'] },
  split_jump: { prime: ['vastus_lateralis', 'glute_max'], assist: ['vastus_medialis', 'gastrocnemius', 'biceps_femoris'], stabilize: ['glute_med', 'foot_ankle', 'transverse_abdominis'] },
  shadow_kick: { prime: ['hip_flexors', 'glute_med'], assist: ['rectus_femoris', 'tfl', 'obliques', 'vastus_lateralis'], stabilize: ['glute_max', 'soleus', 'foot_ankle', 'transverse_abdominis'], note: 'The hip swings the thigh first and the knee straightens last.' },
  bag_kick: { prime: ['hip_flexors', 'glute_med'], assist: ['rectus_femoris', 'tfl', 'obliques', 'vastus_lateralis'], stabilize: ['glute_max', 'soleus', 'foot_ankle', 'transverse_abdominis'], note: 'The hip swings the thigh first and the knee straightens last.' },
  band_kick: { prime: ['hip_flexors', 'rectus_femoris'], assist: ['tfl', 'glute_med', 'obliques', 'vastus_lateralis'], stabilize: ['glute_max', 'soleus', 'foot_ankle', 'transverse_abdominis'] },
  teep: { prime: ['hip_flexors', 'glute_max'], assist: ['rectus_femoris', 'vastus_lateralis', 'rectus_abdominis'], stabilize: ['glute_med', 'foot_ankle', 'transverse_abdominis'] },
  landmine_punch: { prime: ['delt_front', 'pec_upper'], assist: ['triceps_lateral', 'serratus', 'glute_max', 'vastus_lateralis', 'obliques'], stabilize: ['transverse_abdominis', 'rotator_cuff'] },
  lateral_lunge: { prime: ['vastus_lateralis', 'glute_max', 'adductors'], assist: ['vastus_medialis', 'glute_med'], stabilize: ['erectors', 'transverse_abdominis', 'foot_ankle'], note: 'Trains the sideways push behind hooks and kicks.' },
  copenhagen: { prime: ['adductors', 'obliques'], assist: ['glute_med', 'transverse_abdominis'], stabilize: ['rotator_cuff', 'erectors'], note: 'The inner thigh of the top leg holds you up.' },
}
