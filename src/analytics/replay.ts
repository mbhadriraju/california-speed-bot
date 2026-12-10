import type { GameEvent } from '../engine/types'
export function replayFrame(events: readonly GameEvent[], time: number) {
  let low = 0
  let high = events.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (events[middle].at <= time) low = middle + 1
    else high = middle
  }
  let board: Extract<GameEvent, { type: 'board' }> | undefined
  let decision: Extract<GameEvent, { type: 'decision' }> | undefined
  for (let index = low - 1; index >= 0; index--) {
    const event = events[index]
    if (event.type === 'board' && !board) board = event
    if (event.type === 'decision' && !decision) decision = event
    if (board && (decision || time - event.at > 4500)) break
  }
  return { view: board?.view, decision: decision && time - decision.at < 4500 ? decision : undefined }
}
