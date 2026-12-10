export type Difficulty = {
  id: string
  name: string
  recognition: number
  variability: number
  minimum: number
  placement: number
  placementSpread: number
  accuracy: number
  spatial: number
  recovery: number
  decisions: number
  strategy: number
  fatigue: number
  twoHanded: boolean
}

const preset = (
  name: string, low: number, high: number, fast: number, slow: number, miss: number, level: number,
): Difficulty => ({
  id: name.toLowerCase(), name, recognition: (low + high) / 2, variability: (high - low) / 2,
  minimum: low, placement: (fast + slow) / 2, placementSpread: (slow - fast) / 2,
  accuracy: 100 - miss, spatial: 22 + level * 14, recovery: Math.round((slow - fast) * .62),
  decisions: level * 20, strategy: level * 14, fatigue: 0, twoHanded: level >= 4,
})

export const presets = [
  preset('Beginner', 1000, 1800, 300, 500, 25, 0),
  preset('Casual', 650, 1100, 200, 350, 15, 1),
  preset('Intermediate', 400, 700, 120, 220, 8, 2),
  preset('Advanced', 250, 450, 80, 150, 3, 3),
  preset('Expert', 150, 300, 50, 100, 1, 4),
  preset('Superhuman', 40, 100, 20, 50, 0, 5),
]
export const defaultDifficulty = presets[2]

export function adapt(difficulty: Difficulty, recentWins: readonly boolean[]) {
  if (recentWins.length < 3) return difficulty
  const winRate = recentWins.filter(Boolean).length / recentWins.length
  const scale = 1 + (.5 - winRate) * .36
  return {
    ...difficulty, recognition: difficulty.recognition * scale,
    minimum: difficulty.minimum * scale, variability: difficulty.variability * scale,
    placement: difficulty.placement * scale, placementSpread: difficulty.placementSpread * scale,
  }
}
