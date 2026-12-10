import { flushSync } from 'react-dom'
import { metrics } from '../analytics/metrics'
import type { Session } from '../analytics/sessionHistory'
import { saveSession, useHistory } from '../analytics/storage'
import { adapt, defaultDifficulty, presets } from '../bot/difficulty'
import { attachOpponent } from '../bot/opponent'
import { SessionClock } from '../engine/actionQueue'
import { GameEngine } from '../engine/gameEngine'
import { newSeed } from '../engine/random'
import type { Action, GameEvent, Mode } from '../engine/types'
import { cardSound, unlockAudio } from '../input/sound'
import { benchmarkSeed, drillTrials, scenario } from '../training/scenarios'
import { usePreferences } from './preferences'
import { useSession } from './sessionStore'

export type Setup = { mode: Mode; seed?: number; minutes?: number; pattern?: number }
let runtime: {
  engine: GameEngine; clock: SessionClock; setup: Setup; frame: number; motorReady: number
  saved: boolean; deadline: number; seed: number
} | undefined

export function startSession(setup: Setup) {
  stopSession()
  const prefs = usePreferences.getState()
  if (prefs.sounds) unlockAudio()
  const seed = setup.seed ?? (setup.mode === 'benchmark' ? benchmarkSeed : newSeed())
  const fullGame = setup.mode === 'standard' || setup.mode === 'endurance'
  const versus = fullGame || setup.mode === 'race'
  const base = [...presets, ...prefs.profiles].find(preset => preset.id === prefs.difficulty) ?? defaultDifficulty
  const recent = useHistory.getState().sessions.filter(item => item.mode === 'standard' && item.winner && item.opponent?.id === base.id).slice(0, 6)
  const profile = versus ? prefs.adaptive && fullGame ? adapt(base, recent.map(item => item.winner === 'human')) : base : null
  const events: GameEvent[] = []
  const clock = new SessionClock(performance.now())
  const deadline = setup.mode === 'endurance' ? 60000 * (setup.minutes ?? 3) : Infinity
  let game = 0
  let lastRefresh = -100
  let nextGameAt = Infinity
  let finishedAt = 0
  const makeEngine = (at: number) => {
    const gameSeed = (seed + Math.imul(game, 0x9e3779b1)) >>> 0
    const engine = new GameEngine({
      seed: gameSeed, mode: setup.mode, opponent: profile?.name ?? 'Solo', idBase: game * 1000000,
      scenario: fullGame ? undefined : trial => scenario(setup.mode, seed, trial, setup.pattern),
      trials: fullGame ? undefined : drillTrials,
      event: event => {
        events.push(event)
        if (event.type === 'place' && prefs.sounds) cardSound(event.actor === 'bot')
        if (event.type === 'result') {
          finishedAt = event.at
          if (setup.mode === 'endurance' && event.at + 800 < deadline) nextGameAt = event.at + 800
        }
      },
      update: view => useSession.setState({ view }),
    })
    if (profile) attachOpponent(engine, 'bot', profile, gameSeed ^ 0x829a542d)
    engine.start(at)
    return engine
  }

  useSession.setState({ view: null, elapsed: 0, paused: false, session: null, opponentProfile: profile, storageError: '' })
  const active = { engine: makeEngine(0), clock, setup, seed, frame: 0, motorReady: 0, saved: false, deadline }
  runtime = active

  function finish(duration: number) {
    if (active.saved) return
    active.saved = true
    const session: Session = {
      id: crypto.randomUUID(), date: new Date().toISOString(), mode: setup.mode,
      seed, opponent: profile, duration, winner: setup.mode === 'endurance' ? null : active.engine.view.winner,
      humanRemaining: active.engine.view.counts.human,
      events, human: metrics(events, duration), bot: metrics(events, duration, 'bot'),
    }
    useSession.setState({ elapsed: duration, session })
    void saveSession(session).then(storageError => {
      if (runtime === active) useSession.setState({ storageError })
    })
  }

  function frame() {
    if (runtime !== active || active.saved) return
    if (!clock.paused) {
      const elapsed = Math.min(deadline, clock.read(performance.now()))
      if (elapsed >= nextGameAt) {
        game++
        active.engine = makeEngine(nextGameAt)
        nextGameAt = Infinity
        active.motorReady = 0
      }
      const queue = active.engine.queue
      if (queue.next <= elapsed) flushSync(() => queue.advance(elapsed, true))
      else queue.advance(elapsed, true)
      if (elapsed >= deadline) {
        active.engine.finish(null)
        finish(deadline)
        return
      }
      if (active.engine.view.phase === 'complete' && setup.mode !== 'endurance') {
        finish(finishedAt)
        return
      }
      if (elapsed - lastRefresh >= 100) {
        lastRefresh = elapsed
        useSession.setState({ elapsed })
      }
    }
    active.frame = requestAnimationFrame(frame)
  }
  active.engine.queue.advance(0, true)
  active.frame = requestAnimationFrame(frame)
}

export function submitSlot(slot: number, source: Action['source'], eventTime = performance.now()) {
  if (!runtime || runtime.clock.paused || runtime.saved) return
  const { engine, clock } = runtime
  if (engine.view.phase !== 'live') return
  const now = performance.now()
  const stamped = eventTime > 0 && eventTime <= now ? eventTime : now
  const intentAt = clock.read(stamped)
  const target = engine.target(slot) ?? { slot, cardId: '' }
  const { motor, motorDelay } = usePreferences.getState()
  const executeAt = motor ? Math.max(intentAt, runtime.motorReady) + motorDelay : intentAt
  if (motor) runtime.motorReady = executeAt
  engine.submit({ actor: 'human', target, intentAt, source }, executeAt)
}

export function passBoard() {
  if (runtime && !runtime.clock.paused && !runtime.saved) runtime.engine.pass(runtime.clock.read(performance.now()))
}

export function setPaused(paused: boolean) {
  if (!runtime || runtime.saved || runtime.clock.paused === paused) return
  const now = performance.now()
  if (paused) runtime.clock.pause(now)
  else runtime.clock.resume(now)
  runtime.engine.record({ type: 'clock', paused })
  useSession.setState({ paused })
}

export function restartSession() {
  if (runtime) startSession({ ...runtime.setup, seed: runtime.seed })
}

export function stopSession() {
  if (runtime) cancelAnimationFrame(runtime.frame)
  runtime = undefined
  useSession.setState({ view: null, elapsed: 0, paused: false, session: null, opponentProfile: null, storageError: '' })
}
