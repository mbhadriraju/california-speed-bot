import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mode } from '../engine/types'
import { passBoard, restartSession, setPaused, startSession, stopSession, submitSlot } from '../store/sessionRuntime'
import { useSession } from '../store/sessionStore'
import { benchmarkSeed, drillTrials } from '../training/scenarios'

let now = 0
let next = 0
const callbacks = new Map<number, FrameRequestCallback>()
function step(duration = 16) {
  now += duration
  const frame = [...callbacks.values()]
  callbacks.clear()
  for (const callback of frame) callback(now)
}
function playVisibleCards() {
  const view = useSession.getState().view
  if (view?.phase !== 'live') return
  for (const match of view.matches) {
    for (const target of match.targets) {
      if (!view.hidden[target.slot] && view.board[target.slot]?.card.id === target.cardId) submitSlot(target.slot, 'keyboard')
    }
  }
  if (!view.matches.length && !view.hidden.some(Boolean) && ['scanning', 'benchmark'].includes(view.mode)) {
    if (view.trial % 6 === 0) passBoard()
  }
}
function run(limit: number, interactive = true) {
  for (let frame = 0; frame < limit && !useSession.getState().session; frame++) {
    if (interactive) playVisibleCards()
    step()
  }
}
beforeEach(() => {
  now = 0
  next = 0
  callbacks.clear()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callbacks.set(++next, callback)
    return next
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
})
afterEach(() => {
  stopSession()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Local session runtime', () => {
  it.each(['reaction', 'scanning', 'chain', 'race', 'benchmark'] as Mode[])('completes and records %s drills', mode => {
    startSession({ mode, seed: mode === 'benchmark' ? undefined : 972 })
    run(7500)
    const { session } = useSession.getState()
    expect(session?.mode).toBe(mode)
    expect(session?.human.correctTrials).toBe(drillTrials)
    expect(session?.human.trials).toBe(drillTrials)
    expect(session?.human.placed).toBeGreaterThan(0)
    expect(session?.human.median).not.toBeNull()
    if (mode === 'benchmark') expect(session?.seed).toBe(benchmarkSeed)
    if (mode === 'chain') expect(session?.human.transition).not.toBeNull()
  })
  it('completes recurring endurance games and reports thirds at the time limit', () => {
    startSession({ mode: 'endurance', seed: 716, minutes: 1 })
    run(4050)
    const { session } = useSession.getState()
    expect(session?.duration).toBe(60000)
    expect(session?.events.filter(event => event.type === 'result').length).toBeGreaterThan(1)
    expect(new Set(session?.events.flatMap(event => event.type === 'board' ? [event.view.seed] : [])).size).toBeGreaterThan(1)
    expect(session?.human.elapsedThirds.every(value => value !== null)).toBe(true)
  })
  it('freezes time and the board during pause, then restarts from the same seed', () => {
    startSession({ mode: 'standard', seed: 3 })
    step(550)
    step(550)
    const before = useSession.getState()
    expect(before.view?.phase).toBe('live')
    setPaused(true)
    step(5000)
    expect(useSession.getState().elapsed).toBe(before.elapsed)
    expect(useSession.getState().view).toEqual(before.view)
    setPaused(false)
    step(300)
    expect(useSession.getState().elapsed).toBeGreaterThan(before.elapsed)
    restartSession()
    expect(useSession.getState().view?.seed).toBe(3)
    expect(useSession.getState().elapsed).toBe(0)
  })
})
