import type { Actor, GameEvent, Match } from '../engine/types'

export function percentile(values: readonly number[], fraction: number): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const position = fraction * (sorted.length - 1)
  const lower = Math.floor(position)
  return sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower)
}
export const mean = (values: readonly number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

type Placement = Extract<GameEvent, { type: 'place' }>
type Opportunity = { match: Match; places: Placement[]; inputs: number[]; closed?: number; closeReason?: string; recognition: number[]; contested: boolean }
export function metrics(events: readonly GameEvent[], duration: number, actor: Actor = 'human') {
  const opportunities = new Map<number, Opportunity>()
  const slots = Array.from({ length: 8 }, () => ({ count: 0, times: [] as number[] }))
  const reactions: number[] = []
  const completions: number[] = []
  const recognition: number[] = []
  const motorTimes: number[] = []
  const bySize: Record<number, number[]> = { 2: [], 3: [], 4: [] }
  const byDistance: Record<string, number[]> = { Near: [], Medium: [], Far: [] }
  let invalid = 0, placed = 0, missed = 0, recognized = 0, contested = 0, contestsWon = 0, contestsTied = 0
  let correctTrials = 0, trials = 0
  const transitions: number[] = []
  let lastInput: { at: number; round: number | undefined } | undefined

  for (const event of events) {
    if (event.type === 'open') opportunities.set(event.match.id, {
      match: event.match, places: [], inputs: [], recognition: [], contested: false,
    })
    if (event.type === 'reject' && event.actor === actor) invalid++
    if (event.type === 'trial') { trials++; correctTrials += Number(event.success) }
    if (!('matchId' in event) || event.matchId === undefined) continue
    const entry = opportunities.get(event.matchId)
    if (!entry) continue
    if (event.type === 'close') { entry.closed = event.at; entry.closeReason = event.reason }
    if (event.type === 'place') entry.places.push(event)
    if (event.type === 'input' && event.actor === actor && event.validAtInput) entry.inputs.push(event.at)
    if (event.type === 'recognize' && event.actor === actor) entry.recognition.push(event.at - entry.match.visibleAt)
    if (event.type === 'contested') entry.contested = true
  }

  for (const entry of opportunities.values()) {
    const { match, places } = entry
    const own = places.filter(event => event.actor === actor)
    const rival = places.filter(event => event.actor !== actor)
    recognition.push(...entry.recognition)
    placed += own.length
    if (entry.contested) {
      contested++
      if (own.length > rival.length) contestsWon++
      if (own.length === rival.length) contestsTied++
    }
    const first = actor === 'human'
      ? Math.min(entry.inputs[0] ?? Infinity, ...own.map(event => event.inputAt))
      : Math.min(...own.map(event => event.inputAt))
    if (!Number.isFinite(first)) {
      const lifetime = (entry.closed ?? duration) - match.visibleAt
      const closedByRival = rival.length > 0 && entry.closeReason === 'covered'
      if ((closedByRival || entry.closeReason === 'timeout') && lifetime >= 650) missed++
      continue
    }
    recognized++
    const reaction = Math.max(0, first - match.visibleAt)
    reactions.push(reaction)
    const round = match.targets[0]?.round
    if (lastInput?.round === round && lastInput && match.visibleAt >= lastInput.at) transitions.push(first - lastInput.at)
    lastInput = { at: first, round }
    bySize[match.targets.length].push(reaction)
    byDistance[match.distance < 1.5 ? 'Near' : match.distance < 2.4 ? 'Medium' : 'Far'].push(reaction)
    if (own.length && places.length >= match.targets.length) completions.push(places.at(-1)!.at - match.visibleAt)
    for (const item of own) {
      slots[item.target.slot].count++
      slots[item.target.slot].times.push(Math.max(0, item.inputAt - match.visibleAt))
      motorTimes.push(Math.max(0, item.at - item.inputAt))
    }
  }

  const seconds = duration / 1000
  const elapsedThirds = [0, 1, 2].map(i => {
    const start = i * duration / 3, end = (i + 1) * duration / 3
    const samples = [...opportunities.values()].flatMap(({ match, places }) => {
      const first = places.find(event => event.actor === actor)
      return first && match.visibleAt >= start && match.visibleAt < end
        ? [Math.max(0, first.inputAt - match.visibleAt)] : []
    })
    return percentile(samples, .5)
  })
  return {
    reactions, recognition, slots, bySize, byDistance, elapsedThirds, trials, correctTrials,
    average: mean(reactions), median: percentile(reactions, .5), p10: percentile(reactions, .1),
    p90: percentile(reactions, .9), best: percentile(reactions, 0), completion: mean(completions),
    inputToCover: mean(motorTimes), transition: mean(transitions), cardsPerSecond: seconds ? placed / seconds : 0,
    matchesPerMinute: seconds ? recognized * 60 / seconds : 0,
    placed, recognized, contested, contestsWon, contestsTied, invalid, missed,
  }
}
