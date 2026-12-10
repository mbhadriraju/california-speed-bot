import { fullDeck, shuffle } from '../engine/deck'
import { random } from '../engine/random'
import { ranks, type Card, type Mode, type Rank } from '../engine/types'

export const benchmarkSeed = 20260821
export const drillTrials = 12
export type Scenario = { human: Card[]; bot: Card[]; noMatch: boolean }

const patterns = [
  [0, 0, 1, 2, 3, 4, 5, 6],
  [0, 1, 2, 3, 4, 5, 6, 0],
  [0, 1, 2, 1, 3, 0, 4, 5],
  [0, 1, 2, 0, 3, 0, 4, 5],
  [0, 1, 0, 2, 3, 0, 4, 0],
  [0, 1, 2, 3, 4, 5, 6, 7],
]

export function scenario(mode: Mode, seed: number, trial: number, scanningPattern = -1): Scenario {
  const rng = random(seed ^ Math.imul(trial, 0x9e3779b1))
  const rankOrder = shuffle(ranks, rng)
  const cards = shuffle(fullDeck(), rng)
  const take = (rank: Rank) => cards.splice(cards.findIndex(card => card.rank === rank), 1)[0]
  const selected = scanningPattern >= 0 ? scanningPattern : (trial - 1) % patterns.length
  const scanning = mode === 'scanning' || mode === 'benchmark'
  let pattern = scanning ? [...patterns[selected]] : shuffle(patterns[0], rng)
  if (scanning && rng() < .5) pattern = [...pattern.slice(0, 4).reverse(), ...pattern.slice(4).reverse()]
  if (scanning && rng() < .5) pattern = [...pattern.slice(4), ...pattern.slice(0, 4)]
  const board = pattern.map(index => take(rankOrder[index]))
  const chain = mode === 'chain'
  // Drill covers use ranks absent from the opening board. Reserve the first three
  // unique draws for each side so two racers can never accidentally create a pair.
  const safeDraws = chain ? [] : rankOrder.slice(8).map(take)
  const humanDraws = chain ? rankOrder.slice(1, 7).map(take) : safeDraws.slice(0, mode === 'race' ? 2 : 5)
  const botDraws = mode === 'race' ? safeDraws.slice(2) : []
  if (mode !== 'race') cards.push(...safeDraws.slice(humanDraws.length))
  return {
    human: [...board.slice(4), ...humanDraws, ...cards.slice(0, 22 - humanDraws.length)],
    bot: [...board.slice(0, 4), ...botDraws, ...cards.slice(22 - humanDraws.length)],
    noMatch: scanning && selected === 5,
  }
}
