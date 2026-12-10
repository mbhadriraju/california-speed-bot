import type { GameEngine } from '../engine/gameEngine'
import { random } from '../engine/random'
import type { Actor, Match, PublicObservation } from '../engine/types'
import { choose, route } from './decision'
import type { Difficulty } from './difficulty'
import { placements } from './motor'
import { recognitionDelay } from './perception'

type Port = Pick<GameEngine, 'submit' | 'observe' | 'observation' | 'record' | 'canPlace'> & {
  schedule: GameEngine['queue']['schedule']
}

// The engine passes bound capabilities. This function never receives decks, stacks, or the deck RNG.
export function connectOpponent(port: Port, actor: Actor, profile: Difficulty, seed: number) {
  const rng = random(seed)
  const pending = new Set<number>()
  const recognized = new Map<number, Match>()
  const executing = new Set<number>()
  let busyUntil = 0
  let decisionAt = Infinity
  let roundWasLive = false
  const scheduleDecision = (now: number) => {
    const when = Math.max(now + 8, busyUntil)
    if (when >= decisionAt) return
    decisionAt = when
    port.schedule(when, at => {
      if (at !== decisionAt) return
      decisionAt = Infinity
      const view = port.observation(actor)
      if (view.phase !== 'live') return
      const live = new Set(view.matches.map(match => match.id))
      const best = choose([...recognized.values()].filter(match => live.has(match.id)), view, actor, profile, rng)
      if (!best) return
      recognized.delete(best.match.id)
      executing.add(best.match.id)
      port.record({
        type: 'decision', actor, matchId: best.match.id,
        explanation: `Cover up to ${best.discard} cards. Mean distance ${best.match.distance.toFixed(1)}. ${best.rivalSide} on the rival row. ${best.contested} near recent rival placements.`,
      })
      const moves = placements(route(best.targets, actor, profile).slice(0, best.discard), profile, rng)
      busyUntil = at + (moves.at(-1)?.delay ?? 0) + profile.recovery
      for (const move of moves) {
        port.schedule(at + move.delay, exec => {
          const action = { actor, target: move.target, matchId: best.match.id, intentAt: at, source: 'bot' as const }
          if (port.canPlace(action)) port.submit(action, exec, exec)
          else if (port.observation(actor).phase === 'live') {
            port.record({ type: 'reject', actor, target: move.target, reason: 'Planned placement invalidated' })
          }
        })
      }
      port.schedule(busyUntil, next => {
        executing.delete(best.match.id)
        if (recognized.size) scheduleDecision(next)
        observe(port.observation(actor), next)
      })
    })
  }

  function observe(view: PublicObservation, now: number) {
    if (view.phase !== 'live') {
      if (roundWasLive) { pending.clear(); recognized.clear(); executing.clear(); busyUntil = 0; decisionAt = Infinity }
      roundWasLive = false
      return
    }
    roundWasLive = true
    const ids = new Set(view.matches.map(match => match.id))
    for (const id of recognized.keys()) if (!ids.has(id)) recognized.delete(id)
    for (const match of view.matches) {
      if (pending.has(match.id) || recognized.has(match.id) || executing.has(match.id)) continue
      pending.add(match.id)
      const scan = (at: number) => {
        const visible = port.observation(actor).matches.find(item => item.id === match.id)
        if (!visible) {
          pending.delete(match.id)
          return
        }
        if (rng() * 100 >= profile.accuracy && profile.accuracy < 100) {
          // A later sweep can pick up an overlooked match on an unchanged board.
          port.schedule(at + recognitionDelay(visible, profile, rng, at) + 140, scan)
          return
        }
        pending.delete(match.id)
        recognized.set(match.id, visible)
        port.record({ type: 'recognize', actor, matchId: match.id })
        scheduleDecision(at)
      }
      port.schedule(now + recognitionDelay(match, profile, rng, now), scan)
    }
  }
  port.observe(actor, observe)
}

export function attachOpponent(engine: GameEngine, actor: Actor, profile: Difficulty, seed: number) {
  connectOpponent({
    submit: engine.submit.bind(engine), observe: engine.observe.bind(engine),
    observation: engine.observation.bind(engine), record: engine.record.bind(engine),
    canPlace: engine.canPlace.bind(engine), schedule: engine.queue.schedule.bind(engine.queue),
  }, actor, profile, seed)
}
