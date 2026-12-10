import { strict as assert } from 'node:assert'
import { GameEngine } from '../src/engine/gameEngine'
import { attachOpponent } from '../src/bot/opponent'
import { presets } from '../src/bot/difficulty'

const gamesPerPair = Number(process.argv[2] ?? 200)
let total = 0
let longest = 0
for (let low = 0; low < presets.length - 1; low++) {
  for (let high = low + 1; high < presets.length; high++) {
    let wins = 0
    for (let game = 0; game < gamesPerPair; game++) {
      const seed = Math.imul(game + 17, 0x9e3779b1) >>> 0
      const engine = new GameEngine({ mode: 'standard', seed, opponent: 'Simulation' })
      const stronger = game % 2 === 0 ? 'human' : 'bot'
      const weaker = stronger === 'human' ? 'bot' : 'human'
      attachOpponent(engine, stronger, presets[high], seed ^ 0x11223344)
      attachOpponent(engine, weaker, presets[low], seed ^ 0x55667788)
      engine.start()
      let ticks = 0
      while (engine.view.phase !== 'complete') {
        const next = engine.queue.next
        assert.ok(Number.isFinite(next) && ticks++ < 30000, `Stalled game seed ${seed} (${low}/${high})`)
        engine.queue.advance(next)
        const cards = engine.audit()
        assert.equal(cards.length, 52)
        assert.equal(new Set(cards.map(card => card.id)).size, 52)
      }
      const { winner, counts } = engine.view
      assert.ok(winner && counts[winner] === 0)
      wins += Number(winner === stronger)
      longest = Math.max(longest, engine.queue.now)
      total++
    }
    const rate = wins / gamesPerPair
    console.log(`${presets[high].name.padEnd(12)} vs ${presets[low].name.padEnd(12)} ${wins}/${gamesPerPair} (${Math.round(rate * 100)}%)`)
    if (gamesPerPair >= 100) assert.ok(rate > .5, 'Stronger preset lost the head-to-head')
  }
}
console.log(`${total} games complete, card conservation checked on each scheduler step. Longest: ${Math.round(longest / 1000)} simulated seconds.`)
