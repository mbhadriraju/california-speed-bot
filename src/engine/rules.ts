import type { Actor } from './types'

export const actors: Actor[] = ['human', 'bot']
export const rowOf = (slot: number): Actor => slot < 4 ? 'bot' : 'human'
export const slotsOf = (actor: Actor) => actor === 'bot' ? [0, 1, 2, 3] : [4, 5, 6, 7]
export const visibilityDelay = 115
export const continuationWindow = 1050
export const contestWindow = 145
export const slotsDistance = (a: number, b: number) => Math.hypot(a % 4 - b % 4, Math.floor(a / 4) - Math.floor(b / 4))
