import type { Card, Match, Rank, Target } from './types'
import { slotsDistance } from './rules'

export function matchGroups(board: readonly (Card | null)[]): Map<Rank, Target[]> {
  const groups = new Map<Rank, Target[]>()
  board.forEach((card, slot) => {
    if (!card) return
    const target = { slot, cardId: card.id }
    const group = groups.get(card.rank)
    if (group) group.push(target)
    else groups.set(card.rank, [target])
  })
  for (const [rank, targets] of groups) if (targets.length < 2) groups.delete(rank)
  return groups
}

export function matchDistance(targets: Match['targets']) {
  const pairs = targets.flatMap((a, i) => targets.slice(i + 1).map(b => slotsDistance(a.slot, b.slot)))
  return pairs.reduce((sum, distance) => sum + distance, 0) / Math.max(1, pairs.length)
}
