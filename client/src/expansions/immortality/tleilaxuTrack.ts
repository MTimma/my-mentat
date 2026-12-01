import type { TleilaxuTrackSpace } from './types'

export const TLEILAXU_TRACK: TleilaxuTrackSpace[] = [
  { step: 0 },
  { step: 1 },
  { step: 2, bonus: { intrigueCards: 1 } },
  { step: 3 },
  // First player to reach this space also takes the 2 setup spice.
  { step: 4, bonus: { victoryPoints: 1 }, firstSpiceBonus: true },
  { step: 5 },
  { step: 6, bonus: { intrigueCards: 1 } },
  { step: 7, bonus: { victoryPoints: 1 } },
]

export const TLEILAXU_TRACK_MAX_STEP = TLEILAXU_TRACK.length - 1

export function tleilaxuSpace(step: number): TleilaxuTrackSpace | undefined {
  return TLEILAXU_TRACK[step]
}

export function clampTleilaxuStep(step: number): number {
  return Math.max(0, Math.min(TLEILAXU_TRACK_MAX_STEP, step))
}
