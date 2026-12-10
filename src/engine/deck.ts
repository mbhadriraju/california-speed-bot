import { random } from './random'
import { ranks, suits, type Card } from './types'

export const fullDeck = (): Card[] => suits.flatMap(suit => ranks.map(rank => ({
  id: `${rank}-${suit}`, rank, suit,
})))

export function shuffle<T>(values: readonly T[], rng: () => number): T[] {
  const result = [...values]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function deal(seed: number) {
  const deck = shuffle(fullDeck(), random(seed))
  return { human: deck.slice(0, 26), bot: deck.slice(26) }
}
