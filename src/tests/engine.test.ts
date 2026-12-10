import { describe, expect, it } from 'vitest'
import { attachOpponent, connectOpponent } from '../bot/opponent'
import { presets } from '../bot/difficulty'
import { recognitionDelay } from '../bot/perception'
import { placements } from '../bot/motor'
import { metrics, percentile } from '../analytics/metrics'
import { replayFrame } from '../analytics/replay'
import { ActionQueue, SessionClock } from '../engine/actionQueue'
import { deal, fullDeck } from '../engine/deck'
import { GameEngine } from '../engine/gameEngine'
import { matchGroups } from '../engine/matchDetection'
import { random } from '../engine/random'
import type { Actor, GameEvent, Match, Mode, Target } from '../engine/types'
import { scenario } from '../training/scenarios'

function drill(pattern = 0, mode: Mode = 'scanning') {
  const events: GameEvent[] = []
  const engine = new GameEngine({
    seed: 21, mode, opponent: 'Test', trials: 2, event: event => events.push(event),
    scenario: trial => scenario(mode, 21, trial, pattern),
  })
  engine.start()
  return { engine, events }
}

function advanceToLive(engine: GameEngine) {
  for (let step = 0; engine.view.phase !== 'live' && step < 10; step++) engine.queue.advance(engine.queue.next)
  expect(engine.view.phase).toBe('live')
}
function cover(engine: GameEngine, target: Target, actor: Actor, delay = 0, matchId?: number) {
  const intentAt = engine.queue.now
  engine.submit({ actor, target, source: 'test', intentAt, matchId }, intentAt + delay)
}

describe('Deck and matches', () => {
  it('creates and deals 52 unique cards, with deterministic independent shuffles', () => {
    const ordered = fullDeck()
    expect(ordered).toHaveLength(52)
    expect(new Set(ordered.map(card => card.id)).size).toBe(52)
    expect(deal(17)).toEqual(deal(17))
    expect(deal(17)).not.toEqual(deal(18))
    expect(deal(17).human).toHaveLength(26)
    expect(deal(17).bot).toHaveLength(26)
  })
  it('matches ranks across rows, irrespective of suits or adjacency', () => {
    const cards = fullDeck()
    expect([...matchGroups([cards[0], cards[1], cards[2], null, cards[3], cards[4], cards[5], cards[6]])]).toEqual([])
    expect([...matchGroups([cards[0], cards[1], null, null, null, null, null, cards[13]]).values()][0].map(card => card.slot)).toEqual([0, 7])
  })
  it.each([3, 4])('supports %i-card groups and their remaining originals', size => {
    const { engine, events } = drill(size)
    advanceToLive(engine)
    const match = engine.view.matches[0]
    expect(match.targets).toHaveLength(size)
    for (const target of match.targets) {
      cover(engine, target, 'human')
      engine.queue.advance(engine.queue.now)
    }
    expect(events.filter(event => event.type === 'place')).toHaveLength(size)
    expect(engine.audit()).toHaveLength(52)
  })
  it.each(['reaction', 'scanning', 'chain', 'race', 'benchmark'] as const)('conserves unique cards in %s scenarios', mode => {
    for (let trial = 1; trial <= 12; trial++) {
      const setup = scenario(mode, 4, trial)
      expect(setup.human).toHaveLength(26)
      expect(setup.bot).toHaveLength(26)
      expect(new Set([...setup.human, ...setup.bot].map(card => card.id)).size).toBe(52)
    }
  })
})

describe('Simultaneous action processing', () => {
  it('allows each player to cover a different original of the same pair', () => {
    const { engine, events } = drill()
    advanceToLive(engine)
    const match = engine.view.matches[0]
    cover(engine, match.targets[0], 'human')
    cover(engine, match.targets[1], 'bot', 0, match.id)
    engine.queue.advance(engine.queue.now)
    expect(engine.view.counts).toEqual({ human: 21, bot: 21 })
    expect(events.filter(event => event.type === 'contested')).toHaveLength(1)
  })
  it('rejects competing claims on the same card and other illegal targets', () => {
    const { engine, events } = drill()
    advanceToLive(engine)
    const match = engine.view.matches[0]
    const original = match.targets[0]
    const wrong = engine.view.board.findIndex((slot, index) => slot && !match.targets.some(target => target.slot === index))
    cover(engine, original, 'bot', 1, match.id)
    cover(engine, original, 'human', 0)
    cover(engine, engine.target(wrong)!, 'human')
    engine.queue.advance(engine.queue.now + 1)
    expect(events.filter(event => event.type === 'place')).toHaveLength(1)
    expect(events.filter(event => event.type === 'reject').map(event => event.reason)).toEqual([
      'No live match or valid continuation', 'Card already covered',
    ])
  })
  it('establishes timestamp order ahead of submission order and uses stable ties', () => {
    const queue = new ActionQueue()
    const processed: number[] = []
    queue.schedule(15, () => processed.push(15))
    queue.schedule(10, () => processed.push(10))
    queue.schedule(10, () => processed.push(11))
    queue.advance(20)
    expect(processed).toEqual([10, 11, 15])
  })
  it('uses an actual presentation frame for the visibility onset', () => {
    const { engine } = drill()
    engine.queue.advance(440, true)
    expect(engine.view.phase).toBe('dealing')
    expect(engine.observation('bot').board.every(card => card === null)).toBe(true)
    engine.queue.advance(950, true)
    expect(engine.view.matches[0].visibleAt).toBe(950)
  })
  it('locks a winner after the final legal cover', () => {
    const engine = new GameEngine({ seed: 17, mode: 'standard', opponent: 'Test' })
    attachOpponent(engine, 'human', presets[2], 198)
    engine.start()
    for (let steps = 0; engine.view.phase !== 'complete' && steps < 10000; steps++) engine.queue.advance(engine.queue.next)
    expect(engine.view.phase).toBe('complete')
    expect(engine.view.winner).toBe('human')
    expect(engine.view.counts.human).toBe(0)
    expect(engine.audit()).toHaveLength(52)
  })
  it('collects each row into the corresponding deck and redeals without losing cards', () => {
    let seed = 0
    while (true) {
      const { human, bot } = deal(seed)
      if (matchGroups([...bot.slice(0, 4), ...human.slice(0, 4)]).size === 0) break
      seed++
    }
    const engine = new GameEngine({ seed, mode: 'standard', opponent: 'Test' })
    engine.start()
    advanceToLive(engine)
    engine.queue.advance(engine.queue.now + 201)
    expect(engine.view.phase).toBe('collecting')
    engine.queue.advance(engine.queue.now + 450)
    expect(engine.view.round).toBe(2)
    expect(engine.view.counts.human).toBe(22)
    expect(engine.view.counts.bot).toBe(22)
    const initial = deal(seed)
    expect(engine.view.board.slice(0, 4).map(slot => slot?.card)).toEqual(initial.bot.slice(4, 8))
    expect(engine.view.board.slice(4).map(slot => slot?.card)).toEqual(initial.human.slice(4, 8))
    expect(new Set(engine.audit().map(card => card.id)).size).toBe(52)
  })
  it('accepts no-match submissions only on scanning and benchmark and tests correctness', () => {
    const { engine, events } = drill(5)
    advanceToLive(engine)
    engine.pass(engine.queue.now)
    engine.queue.advance(engine.queue.now)
    expect(events.find(event => event.type === 'trial')).toMatchObject({ success: true })
  })
  it('reveals new chain opportunities without redealing', () => {
    const { engine, events } = drill(0, 'chain')
    advanceToLive(engine)
    const match = engine.view.matches[0]
    cover(engine, match.targets[0], 'human')
    engine.queue.advance(engine.queue.now + 150)
    expect(engine.view.matches[0].id).not.toBe(match.id)
    expect(events.filter(event => event.type === 'reset')).toHaveLength(1)
  })
})

describe('Bot and timing', () => {
  it('samples within each preset range and applies spatial and two-handed parameters', () => {
    const near = { distance: 1 } as Match
    const far = { distance: Math.sqrt(10) } as Match
    for (const profile of presets) {
      const rng = random(1)
      const delays = Array.from({ length: 100 }, () => recognitionDelay(far, profile, rng, 0))
      expect(new Set(delays).size).toBeGreaterThan(10)
      expect(Math.min(...delays)).toBeGreaterThanOrEqual(profile.minimum)
      expect(Math.max(...delays)).toBeLessThanOrEqual(profile.recognition + profile.variability)
      expect(recognitionDelay(far, profile, () => .4, 0)).toBeGreaterThan(recognitionDelay(near, profile, () => .4, 0))
    }
    const targets = [{ slot: 1, cardId: 'a' }, { slot: 2, cardId: 'b' }]
    const one = placements(targets, { ...presets[4], twoHanded: false }, () => .5)
    const two = placements(targets, presets[4], () => .5)
    expect(two[0].delay).toBe(one[0].delay)
    expect(two[1].delay).toBeLessThan(one[1].delay)
  })
  it('never receives a hidden face or a deck through the observation port', () => {
    const { engine } = drill(0)
    const phases: string[] = []
    engine.observe('bot', view => {
      phases.push(view.phase)
      expect(Object.keys(view).sort()).toEqual(['board', 'counts', 'matches', 'phase', 'rivalSlots'])
      if (view.phase !== 'live') expect(view.board.every(card => card === null)).toBe(true)
    })
    advanceToLive(engine)
    cover(engine, engine.view.matches[0].targets[0], 'human')
    engine.queue.advance(engine.queue.now)
    expect(engine.observation('bot').board.filter(Boolean)).toHaveLength(7)
    expect(phases).toContain('dealing')
  })
  it('does not recognize before minimum latency or use a zero-accuracy opportunity', () => {
    const { engine, events } = drill(0)
    connectOpponent({
      submit: engine.submit.bind(engine), observe: engine.observe.bind(engine), observation: engine.observation.bind(engine),
      record: engine.record.bind(engine), canPlace: engine.canPlace.bind(engine), schedule: engine.queue.schedule.bind(engine.queue),
    }, 'bot', { ...presets[0], accuracy: 0 }, 12)
    advanceToLive(engine)
    engine.queue.advance(engine.queue.now + 4700)
    expect(events.some(event => event.type === 'recognize')).toBe(false)
  })
  it('reproduces placements and decision timestamps with fixed seeds', () => {
    function run() {
      const events: GameEvent[] = []
      const engine = new GameEngine({ mode: 'standard', seed: 81, opponent: 'Test', event: event => events.push(event) })
      attachOpponent(engine, 'human', presets[2], 56)
      attachOpponent(engine, 'bot', presets[3], 781)
      engine.start()
      for (let steps = 0; engine.view.phase !== 'complete' && steps < 10000; steps++) engine.queue.advance(engine.queue.next)
      expect(engine.view.phase).toBe('complete')
      return events
    }
    expect(run()).toEqual(run())
  })
  it('removes paused time from action timestamps without discarding pending tasks', () => {
    const clock = new SessionClock(100)
    const queue = new ActionQueue()
    const calls: number[] = []
    queue.schedule(45, at => calls.push(at))
    clock.pause(130)
    queue.advance(clock.read(9130))
    expect(calls).toEqual([])
    clock.resume(9130)
    queue.advance(clock.read(9145))
    expect(calls).toEqual([45])
  })
  it('derives observable first input, motor delay, completion and replay state', () => {
    const { engine, events } = drill(0)
    advanceToLive(engine)
    const match = engine.view.matches[0]
    engine.queue.advance(engine.queue.now + 250)
    cover(engine, match.targets[0], 'human', 60)
    cover(engine, match.targets[1], 'human', 80)
    engine.queue.advance(engine.queue.now + 100)
    const stats = metrics(events, engine.queue.now)
    expect(stats.median).toBe(250)
    expect(stats.inputToCover).toBe(70)
    expect(stats.completion).toBe(330)
    expect(replayFrame(events, match.visibleAt).view?.matches[0].id).toBe(match.id)
    expect(percentile([200, 300, 400], .9)).toBe(380)
  })
  it('excludes opportunities the rival eliminated before a reasonable response window', () => {
    const { engine, events } = drill(0)
    advanceToLive(engine)
    engine.queue.advance(engine.queue.now + 120)
    for (const target of engine.view.matches[0].targets) cover(engine, target, 'bot')
    engine.queue.advance(engine.queue.now + 90)
    expect(metrics(events, engine.queue.now).missed).toBe(0)
  })
})
