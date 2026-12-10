import { rowOf, slotsDistance } from '../engine/rules'
import type { Actor, Match, PublicObservation, Target } from '../engine/types'
import type { Difficulty } from './difficulty'

export function choose(
  opportunities: Match[], view: PublicObservation, actor: Actor, profile: Difficulty, rng: () => number,
) {
  const decisions = profile.decisions / 100
  const strategy = profile.strategy / 100
  const candidates = opportunities.map(match => {
    const targets = match.targets.filter(target => view.board[target.slot]?.id === target.cardId)
    const contested = targets.filter(target => view.rivalSlots.slice(-4).includes(target.slot)).length
    const rivalSide = targets.filter(target => rowOf(target.slot) !== actor).length
    const discard = Math.min(view.counts[actor], targets.length)
    const exposure = view.board.filter(card => card && card.rank !== match.rank).length / 8
    const motor = profile.placement * (profile.twoHanded ? Math.ceil(discard / 2) : discard)
    const urgency = contested / Math.max(1, targets.length)
    const score = decisions * (discard * 2.5 - match.distance * .55 - motor / 500
      + urgency * .7 - exposure * match.distance * .08) + strategy * rivalSide + rng() * (1.2 - decisions)
    return { match, targets, score, discard, contested, rivalSide }
  }).filter(candidate => candidate.targets.length >= 2 && candidate.discard >= 1)
  return candidates.sort((a, b) => b.score - a.score)[0]
}

export function route(targets: readonly Target[], actor: Actor, profile: Difficulty) {
  const remaining = [...targets]
  const result: Target[] = []
  let last = actor === 'bot' ? 0 : 4
  while (remaining.length) {
    remaining.sort((a, b) => reach(a) - reach(b))
    const target = remaining.shift()!
    result.push(target)
    last = target.slot
  }
  return result

  function reach(target: Target) {
    return slotsDistance(last, target.slot) * (.2 + profile.decisions / 100)
      - (rowOf(target.slot) !== actor ? profile.strategy / 42 : 0)
  }
}
