import { ActionQueue } from './actionQueue'
import { deal, shuffle } from './deck'
import { matchDistance, matchGroups } from './matchDetection'
import { random } from './random'
import { actors, contestWindow, continuationWindow, rowOf, slotsOf, visibilityDelay } from './rules'
import type { Action, Actor, Card, EventData, GameEvent, Match, Mode, Phase, PublicObservation, Slot, Target, View } from './types'

type Decks = Record<Actor, Card[]>
type Claim = { match: Match; first: number; last: number; actors: Set<Actor>; played: Target[] }
type TrialSetup = Decks & { noMatch: boolean }
type Options = {
  mode: Mode
  seed: number
  opponent: string
  idBase?: number
  trials?: number
  scenario?: (trial: number) => TrialSetup
  event?: (event: GameEvent) => void
  update?: (view: View) => void
}

export class GameEngine {
  readonly queue = new ActionQueue()
  #options: Options
  #rng: () => number
  #decks: Decks
  #stacks: Slot[][] = Array.from({ length: 8 }, () => [])
  #hidden = Array<boolean>(8).fill(false)
  #phase: Phase = 'waiting'
  #round = 0
  #trial = 0
  #winner: Actor | null = null
  #feedback = ''
  #matches = new Map<number, Match>()
  #claims = new Map<number, Claim>()
  #contestants = new Map<number, Set<Actor>>()
  #serial = 0
  #observers: ((at: number) => void)[] = []
  #rivalSlots: Record<Actor, number[]> = { human: [], bot: [] }
  #trialScore = { human: 0, bot: 0 }
  #noMatch = false
  #requiredCovers = 0
  #generation = 0
  #settle = 0

  constructor(options: Options) {
    this.#options = options
    this.#serial = options.idBase ?? 0
    this.#rng = random(options.seed ^ 0x31415926)
    this.#decks = deal(options.seed)
  }

  get view(): View {
    return {
      phase: this.#phase, board: this.#stacks.map(stack => stack.at(-1) ?? null),
      hidden: [...this.#hidden], counts: { human: this.#decks.human.length, bot: this.#decks.bot.length },
      matches: [...this.#matches.values()], round: this.#round, trial: this.#trial,
      trials: this.#options.trials ?? 0, winner: this.#winner, opponent: this.#options.opponent,
      mode: this.#options.mode, seed: this.#options.seed, feedback: this.#feedback,
    }
  }

  // Used by headless invariants. Opponents receive only the observation port.
  audit() {
    return [...this.#decks.human, ...this.#decks.bot, ...this.#stacks.flatMap(stack => stack.map(slot => slot.card))]
  }

  observe(actor: Actor, observer: (view: PublicObservation, at: number) => void) {
    this.#observers.push(at => observer(this.observation(actor), at))
  }

  observation(actor: Actor): PublicObservation {
    const view = this.view
    return {
      phase: view.phase, counts: view.counts, matches: view.matches,
      board: view.board.map((slot, index) => view.phase === 'live' && !view.hidden[index] ? slot?.card ?? null : null),
      rivalSlots: [...this.#rivalSlots[actor === 'human' ? 'bot' : 'human']],
    }
  }

  start(at = 0) {
    if (this.#round || this.#trial) return
    this.queue.schedule(at, () => {
      if (this.#options.scenario) this.#nextTrial()
      else this.#dealRound()
    })
  }

  record(data: EventData) {
    this.#options.event?.({ ...data, at: this.queue.now })
    if (data.type !== 'decision' && data.type !== 'input') return
    const id = data.matchId
    if (id === undefined) return
    const participants = this.#contestants.get(id) ?? new Set<Actor>()
    const contested = participants.size === 1 && !participants.has(data.actor)
    participants.add(data.actor)
    this.#contestants.set(id, participants)
    if (contested) this.record({ type: 'contested', matchId: id })
  }

  #publish() {
    const view = this.view
    this.record({ type: 'board', view })
    this.#options.update?.(view)
    this.#observers.forEach(observer => observer(this.queue.now))
  }

  target(slot: number) {
    const top = this.#stacks[slot]?.at(-1)
    return top && !this.#hidden[slot] && this.#phase === 'live' ? { slot, cardId: top.card.id, round: this.#round } : null
  }

  submit(action: Action, executeAt: number, inputAt = action.intentAt) {
    this.queue.schedule(inputAt, () => {
      const isCurrentRound = action.target.round === undefined || action.target.round === this.#round
      const match = isCurrentRound && this.#phase === 'live' ? this.#legalMatch(action) : undefined
      this.record({
        type: 'input', actor: action.actor, target: action.target, source: action.source,
        matchId: match?.id, validAtInput: Boolean(match && this.target(action.target.slot)?.cardId === action.target.cardId),
      })
    })
    this.queue.schedule(executeAt, () => this.#place(action))
  }

  #legalMatch(action: Action) {
    const contains = (match: Match) => match.targets.some(target => target.cardId === action.target.cardId && target.slot === action.target.slot)
    const now = this.queue.now
    const live = [...this.#matches.values()].find(match => (action.matchId === undefined || match.id === action.matchId) && contains(match))
    if (live) return live
    for (const claim of this.#claims.values()) {
      if (action.matchId !== undefined && claim.match.id !== action.matchId) continue
      if (!contains(claim.match) || now > claim.last + continuationWindow) continue
      const timelyContest = action.intentAt <= claim.first + contestWindow && now <= claim.first + contestWindow + 220
      if (claim.actors.has(action.actor) || timelyContest) return claim.match
    }
  }

  canPlace(action: Action) {
    return (action.target.round === undefined || action.target.round === this.#round)
      && this.target(action.target.slot)?.cardId === action.target.cardId && Boolean(this.#legalMatch(action))
  }

  #place(action: Action) {
    const { actor, target } = action
    const reject = (reason: string) => this.record({ type: 'reject', actor, target, reason })
    if (this.#phase !== 'live') return reject('Board unavailable')
    if (target.round !== undefined && target.round !== this.#round) return reject('Card belongs to an earlier deal')
    if (this.target(target.slot)?.cardId !== target.cardId) return reject('Card already covered')
    const match = this.#legalMatch(action)
    if (!match) return reject('No live match or valid continuation')
    const card = this.#decks[actor].shift()
    if (!card) return reject('Draw pile empty')
    const now = this.queue.now
    let claim = this.#claims.get(match.id)
    if (!claim) {
      claim = { match, first: now, last: now, actors: new Set(), played: [] }
      this.#claims.set(match.id, claim)
    }
    claim.actors.add(actor)
    claim.last = now
    claim.played.push(target)
    this.#trialScore[actor]++
    const recent = this.#rivalSlots[actor]
    recent.push(target.slot)
    if (recent.length > 12) recent.shift()
    const stack = this.#stacks[target.slot]
    stack.push({ card, owner: actor, depth: stack.length + 1 })
    this.#hidden[target.slot] = true
    this.record({ type: 'place', actor, target, matchId: match.id, inputAt: action.intentAt })
    this.#refresh('covered')
    if (!this.#decks[actor].length) {
      // Show the winning cover, then publish the final result.
      this.#hidden[target.slot] = false
      if (this.#options.scenario) this.#endTrial(actor === 'human', 'Draw pile cleared', 'end')
      else this.finish(actor)
      return
    }
    this.#publish()
    const generation = this.#generation
    this.queue.schedule(now + visibilityDelay, () => {
      if (this.#generation !== generation || this.#phase !== 'live') return
      this.#hidden[target.slot] = false
      this.#refresh('changed')
      this.#publish()
      this.#scheduleSettle()
    }, true)
  }

  #refresh(reason: 'covered' | 'changed') {
    const board = this.#stacks.map((stack, i) => this.#hidden[i] ? null : stack.at(-1)?.card ?? null)
    const groups = matchGroups(board)
    for (const [id, match] of this.#matches) {
      const current = groups.get(match.rank)
      if (current && current.every(target => match.targets.some(original => original.cardId === target.cardId))) {
        groups.delete(match.rank)
        continue
      }
      this.#matches.delete(id)
      this.record({ type: 'close', matchId: id, reason })
    }
    for (const [rank, targets] of groups) {
      const match: Match = { id: ++this.#serial, rank, targets: targets.map(target => ({ ...target, round: this.#round })), visibleAt: this.queue.now, distance: matchDistance(targets) }
      this.#matches.set(match.id, match)
      this.record({ type: 'open', match })
    }
    for (const [id, claim] of this.#claims) {
      if (claim.last + continuationWindow < this.queue.now || claim.played.length === claim.match.targets.length) this.#claims.delete(id)
    }
  }

  #dealRound() {
    this.#generation++
    this.#round++
    this.#phase = 'dealing'
    this.#stacks = Array.from({ length: 8 }, () => [])
    this.#hidden = Array<boolean>(8).fill(true)
    this.#claims.clear()
    this.#contestants.clear()
    for (let slot = 0; slot < 8; slot++) {
      const actor = rowOf(slot)
      const card = this.#decks[actor].shift()
      if (card) this.#stacks[slot].push({ card, owner: actor, depth: 1 })
    }
    this.record({ type: 'reset', round: this.#round })
    this.#publish()
    this.queue.schedule(this.queue.now + 440, () => {
      if (this.#phase !== 'dealing') return
      this.#phase = 'live'
      this.#hidden.fill(false)
      if (!this.#decks.human.length || !this.#decks.bot.length) {
        this.finish(!this.#decks.human.length ? 'human' : 'bot')
        return
      }
      this.#refresh('changed')
      this.#requiredCovers = [...this.#matches.values()].reduce((count, match) => count + match.targets.length, 0)
      this.#publish()
      if (this.#options.scenario) {
        const generation = this.#generation
        this.queue.schedule(this.queue.now + (this.#options.mode === 'chain' ? 12000 : 5000), () => {
          if (this.#phase === 'live' && this.#generation === generation) this.#endTrial(false, 'Time expired', 'timeout')
        })
      }
      this.#scheduleSettle()
    }, true)
  }

  #scheduleSettle() {
    if (this.#phase !== 'live' || this.#matches.size || this.#hidden.some(Boolean) || this.#noMatch) return
    const token = ++this.#settle
    const generation = this.#generation
    const lastClaim = Math.max(this.queue.now, ...[...this.#claims.values()]
      .filter(claim => claim.match.targets.some(target => this.target(target.slot)?.cardId === target.cardId))
      .map(claim => claim.last + continuationWindow))
    this.queue.schedule(lastClaim + 200, () => {
      if (this.#phase !== 'live' || token !== this.#settle || generation !== this.#generation || this.#matches.size || this.#hidden.some(Boolean)) return
      if (this.#options.scenario) {
        const { human, bot } = this.#trialScore
        const success = this.#options.mode === 'race' ? human > bot : human >= this.#requiredCovers
        const detail = this.#options.mode === 'race'
          ? human === bot ? 'Split result' : success ? 'You won the race' : 'Opponent won the race'
          : success ? 'Board cleared' : 'Match left unfinished'
        this.#endTrial(success, detail, 'end')
      } else this.#collect()
    })
  }

  #collect() {
    this.#phase = 'collecting'
    this.#publish()
    this.queue.schedule(this.queue.now + 390, () => {
      if (this.#phase !== 'collecting') return
      for (const actor of actors) {
        const order = shuffle(slotsOf(actor), this.#rng)
        this.#decks[actor].push(...order.flatMap(slot => this.#stacks[slot].map(item => item.card)))
      }
      this.#dealRound()
    })
  }

  #nextTrial() {
    const scenario = this.#options.scenario
    if (!scenario) return
    this.#trial++
    const setup = scenario(this.#trial)
    this.#decks = { human: setup.human, bot: setup.bot }
    this.#noMatch = setup.noMatch
    this.#trialScore = { human: 0, bot: 0 }
    this.#stacks = Array.from({ length: 8 }, () => [])
    this.#hidden.fill(false)
    this.#phase = 'waiting'
    this.#publish()
    const delay = this.#options.mode === 'reaction' || this.#options.mode === 'benchmark' ? 500 + this.#rng() * 1500 : 430
    this.queue.schedule(this.queue.now + delay, () => {
      if (this.#phase === 'waiting') this.#dealRound()
    })
  }

  pass(at: number) {
    this.queue.schedule(at, () => {
      if (this.#phase !== 'live' || this.#trialScore.human > 0 || !['scanning', 'benchmark'].includes(this.#options.mode)) return
      this.#endTrial(this.#noMatch, this.#noMatch ? 'Correct. No matches on this board.' : 'A match was still available.', 'end')
    })
  }

  #endTrial(success: boolean, detail: string, reason: 'end' | 'timeout') {
    this.#feedback = detail
    this.record({ type: 'trial', trial: this.#trial, success, detail })
    for (const id of this.#matches.keys()) this.record({ type: 'close', matchId: id, reason })
    this.#matches.clear()
    if (this.#trial >= (this.#options.trials ?? 0)) this.finish(null)
    else {
      this.#phase = 'collecting'
      this.#publish()
      this.queue.schedule(this.queue.now + 650, () => {
        if (this.#phase === 'collecting') this.#nextTrial()
      })
    }
  }

  finish(winner: Actor | null) {
    if (this.#phase === 'complete') return
    this.#phase = 'complete'
    this.#winner = winner
    for (const id of this.#matches.keys()) this.record({ type: 'close', matchId: id, reason: 'end' })
    this.#matches.clear()
    this.record({ type: 'result', winner, counts: this.view.counts })
    this.#publish()
  }
}
