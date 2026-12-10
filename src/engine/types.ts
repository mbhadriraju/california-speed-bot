export const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export const suits = ['spades', 'hearts', 'clubs', 'diamonds'] as const
export type Rank = typeof ranks[number]
export type Suit = typeof suits[number]
export type Card = Readonly<{ id: string; rank: Rank; suit: Suit }>
export type Actor = 'human' | 'bot'
export type Mode = 'standard' | 'reaction' | 'scanning' | 'chain' | 'race' | 'endurance' | 'benchmark'
export type Phase = 'waiting' | 'dealing' | 'live' | 'collecting' | 'complete'
export type Slot = Readonly<{ card: Card; owner: Actor; depth: number }>
export type Target = Readonly<{ slot: number; cardId: string; round?: number }>
export type Match = Readonly<{ id: number; rank: Rank; targets: readonly Target[]; visibleAt: number; distance: number }>
export type View = Readonly<{
  phase: Phase
  board: readonly (Slot | null)[]
  hidden: readonly boolean[]
  counts: Readonly<Record<Actor, number>>
  matches: readonly Match[]
  round: number
  trial: number
  trials: number
  winner: Actor | null
  opponent: string
  mode: Mode
  seed: number
  feedback: string
}>
export type PublicObservation = Readonly<{
  phase: Phase
  matches: readonly Match[]
  board: readonly (Card | null)[]
  counts: Readonly<Record<Actor, number>>
  rivalSlots: readonly number[]
}>
export type Action = {
  actor: Actor; target: Target; matchId?: number; intentAt: number; source: 'keyboard' | 'pointer' | 'bot' | 'test'
}
export type EventData =
  | { type: 'board'; view: View }
  | { type: 'open'; match: Match }
  | { type: 'close'; matchId: number; reason: 'changed' | 'covered' | 'timeout' | 'end' }
  | { type: 'input'; actor: Actor; target: Target; source: Action['source']; matchId?: number; validAtInput: boolean }
  | { type: 'place'; actor: Actor; target: Target; matchId: number; inputAt: number }
  | { type: 'reject'; actor: Actor; target: Target; reason: string }
  | { type: 'recognize'; actor: Actor; matchId: number }
  | { type: 'decision'; actor: Actor; matchId: number; explanation: string }
  | { type: 'contested'; matchId: number }
  | { type: 'reset'; round: number }
  | { type: 'trial'; trial: number; success: boolean; detail: string }
  | { type: 'clock'; paused: boolean }
  | { type: 'result'; winner: Actor | null; counts: View['counts'] }
export type GameEvent = EventData & { at: number }
