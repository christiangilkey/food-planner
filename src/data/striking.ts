import type { StrikeType } from '../types'
import type { Claim } from './conditions'
import type { StrikeArt } from './training'

// Boxing and Muay Thai training: what each session is for, the 8-week plan, and the studies behind it.

export const STRIKE_ARTS: StrikeArt[] = ['boxing', 'muaythai']
export const ART_LABEL: Record<StrikeArt, string> = { boxing: 'Boxing', muaythai: 'Muay Thai' }

export const STRIKE_TYPES: Record<StrikeArt, { id: StrikeType; label: string; detail: string }[]> = {
  boxing: [
    { id: 'power', label: 'Punch power', detail: 'Heavy leg work, jumps, throws and hard single punches, with full rests' },
    { id: 'speed', label: 'Hand speed', detail: '3-second all-out bursts with short breaks' },
    { id: 'rounds', label: 'Rounds', detail: 'Timed rounds for technique and fitness' },
  ],
  muaythai: [
    { id: 'power', label: 'Kick power', detail: 'Squats, jumps and hard single kicks, with full rests' },
    { id: 'speed', label: 'Kick speed', detail: 'Fast kicks against a light band, then jumps' },
    { id: 'rounds', label: 'Rounds', detail: '30 seconds hard, 30 seconds easy, mixing kicks and punches' },
  ],
}
export const strikeType = (art: StrikeArt, id: StrikeType) => STRIKE_TYPES[art].find((x) => x.id === id)!

export type StrikePhase = 'learn' | 'strength' | 'power' | 'test'
export const STRIKE_WEEKS = 8
export const STRIKE_PHASES: { id: StrikePhase; from: number; to: number; label: string; detail: string }[] = [
  { id: 'learn', from: 1, to: 2, label: 'Learn', detail: 'Lighter weights and easy jumps while you get the movements right.' },
  { id: 'strength', from: 3, to: 5, label: 'Strength', detail: 'Heavier lifts, and full effort on every throw, jump and strike.' },
  { id: 'power', from: 6, to: 7, label: 'Power', detail: 'Hard strikes straight after each heavy set.' },
  { id: 'test', from: 8, to: 8, label: 'Easy week', detail: 'Half the work, then test yourself again.' },
]
export const phaseOf = (week: number) => STRIKE_PHASES.find((x) => week >= x.from && week <= x.to) ?? STRIKE_PHASES[0]

export const STRIKE_CLAIMS: Record<'punch' | 'legs' | 'bursts' | 'trunk' | 'slowing' | 'kick' | 'jumps' | 'bands' | 'hips' | 'rounds', Claim> = {
  punch: { text: 'Boxers who added two sessions a week of rotational strength work, jumps, medicine-ball punch throws and wall punch holds for 8 weeks improved their jab and both hooks more than boxers who only boxed. The cross did not clearly differ, and 31 of 45 boxers finished the study.', evidence: 'limited', sources: ['pinto_punch'] },
  legs: { text: 'Harder punchers have stronger, more explosive legs. Upper-body maximum strength did not separate hard punchers from light ones in a review, though one small study linked it to punch force too. Tired legs lower punch force.', evidence: 'moderate', sources: ['beattie_punch', 'dunn_punch', 'loturco_punch', 'dunn_fatigue'] },
  bursts: { text: 'Three rounds of 14 all-out 3-second bursts on the bag, three times a week for 4 weeks, raised punching force in experienced boxers and punch speed in elite ones.', evidence: 'limited', sources: ['kamandulis_bag', 'tian_bag'] },
  trunk: { text: 'In a 6-week study of 12 Muay Thai athletes, core holds raised the force of their strikes and moving core exercises raised the speed. A review of 8 studies also found that core training helps striking.', evidence: 'limited', sources: ['lee_core', 'zhang_core'] },
  slowing: { text: 'College boxers who ended each heavy set as soon as the bar slowed down gained more straight-punch force than those who did a fixed number of reps.', evidence: 'limited', sources: ['han_velocity'] },
  kick: { text: 'Muay Thai fighters who did heavy squats followed by explosive roundhouse kicks, three times a week for 6 weeks, landed kicks sooner and kept them up better over repeated kicks. The study did not measure kick force.', evidence: 'limited', sources: ['tengku_squat_kick'] },
  jumps: { text: 'In elite taekwondo athletes, 8 weeks of jump training raised kick speed and kick power more than heavy lifting did. Pooled studies of martial artists also show that jump training builds strength and power.', evidence: 'moderate', sources: ['yu_plyo_kick', 'cheng_plyo_kick', 'yuan_plyo'] },
  bands: { text: 'Kicking against a light band tied to the ankle made kicks faster in two small taekwondo studies. In the 8-week one, impact scores went up too.', evidence: 'limited', sources: ['jakubiak_band_kick', 'paulauskas_band_kick'] },
  hips: { text: 'Harder roundhouse kicks start with a fast hip and thigh. Turning the standing foot and the hips adds force.', evidence: 'moderate', sources: ['huang_kick', 'razm_kicks'] },
  rounds: { text: 'Ten 30-second all-out rounds with 30 seconds of rest, three times a week for 2 weeks, raised short-burst power in elite Muay Thai fighters.', evidence: 'limited', sources: ['tengku_hiit'] },
}
export const STRIKE_CLAIMS_FOR: Record<StrikeArt, Record<StrikeType, Claim[]>> = {
  boxing: {
    power: [STRIKE_CLAIMS.punch, STRIKE_CLAIMS.legs, STRIKE_CLAIMS.slowing, STRIKE_CLAIMS.trunk],
    speed: [STRIKE_CLAIMS.bursts, STRIKE_CLAIMS.trunk],
    rounds: [STRIKE_CLAIMS.legs],
  },
  muaythai: {
    power: [STRIKE_CLAIMS.kick, STRIKE_CLAIMS.jumps, STRIKE_CLAIMS.hips],
    speed: [STRIKE_CLAIMS.bands, STRIKE_CLAIMS.jumps, STRIKE_CLAIMS.hips],
    rounds: [STRIKE_CLAIMS.rounds],
  },
}

export const STRIKE_CONVENTION = 'The 8-week plan, the mix of exercises in each session and the lighter doses for beginners are this app’s choice, built from the studies cited here.'
/** What the research can't promise, in plain words. */
export const STRIKE_LIMITS = 'These are small studies, mostly of trained fighters, so your results may differ. Most kick studies were done in taekwondo and measured speed more often than force.'

export const STRIKE_SAFETY: { text: string; sources: Claim['sources'] }[] = [
  { text: 'Wrap your hands and wear bag gloves. Hand and wrist injuries are common in boxing, even in training.', sources: ['loosemore_hands'] },
  { text: 'Turn on the ball of your standing foot when you kick, so your knee doesn’t take the twist. Build up slowly on the bag until your shins are used to it.', sources: ['razm_kicks'] },
  { text: 'This is bag and strength work, not sparring. Repeated hits to the head are linked to lasting brain changes in boxers.', sources: ['sameer_head'] },
]
