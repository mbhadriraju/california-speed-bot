import type { Difficulty } from '../bot/difficulty'
import type { Actor, GameEvent, Mode } from '../engine/types'
import { metrics } from './metrics'

export type Session = {
  id: string; date: string; seed: number; mode: Mode; opponent: Difficulty | null
  duration: number; winner: Actor | null; humanRemaining: number; events: GameEvent[]
  human: ReturnType<typeof metrics>; bot: ReturnType<typeof metrics>
}
export type SessionOverview = Omit<Session, 'events'>

export function download(data: string, name: string, mime: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function sessionsCsv(sessions: readonly SessionOverview[]) {
  const csvCell = (value: unknown) => '"' + String(value ?? '').replaceAll('"', '""') + '"'
  return [
    ['date', 'mode', 'seed', 'opponent', 'winner', 'duration_ms', 'average_ms', 'median_ms', 'p10_ms', 'p90_ms', 'fastest_ms',
      'cards_per_second', 'matches_per_minute', 'contested_win_percent', 'invalid', 'missed', 'completion_ms', 'trials_correct', 'trials_total'],
    ...sessions.map(({ date, mode, seed, opponent, winner, duration, human }) => [
      date, mode, seed, opponent?.name, winner, duration, human.average, human.median, human.p10, human.p90, human.best,
      human.cardsPerSecond, human.matchesPerMinute, human.contested ? 100 * human.contestsWon / human.contested : '',
      human.invalid, human.missed, human.completion, human.correctTrials, human.trials,
    ]),
  ].map(row => row.map(csvCell).join(',')).join('\n')
}
