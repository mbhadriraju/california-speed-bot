import type { Match } from '../engine/types'
import type { Difficulty } from './difficulty'

export function recognitionDelay(match: Match, profile: Difficulty, rng: () => number, elapsed: number) {
  const sample = (rng() + rng() + rng()) / 3
  const separation = Math.max(0, Math.min(1, (match.distance - 1) / (Math.sqrt(10) - 1)))
  const scan = separation * (1 - profile.spatial / 100) * .48
  const position = Math.min(1, sample + scan)
  const low = Math.max(profile.minimum, profile.recognition - profile.variability)
  const high = Math.max(low, profile.recognition + profile.variability)
  const fatigue = 1 + Math.min(1, elapsed / 180000) * profile.fatigue / 100
  return (low + (high - low) * position) * fatigue
}
