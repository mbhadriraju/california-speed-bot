import type { Target } from '../engine/types'
import type { Difficulty } from './difficulty'

export function placements(targets: readonly Target[], profile: Difficulty, rng: () => number) {
  let elapsed = 0
  return targets.map((target, index) => {
    const delay = Math.max(10, profile.placement + (rng() * 2 - 1) * profile.placementSpread)
    // Off-hand cards share the same movement burst and land slightly later.
    elapsed += profile.twoHanded && index % 2 === 1 ? Math.min(25, delay * .22) : delay
    return { target, delay: elapsed }
  })
}
