import { ArrowUpRight, Crosshair, Eye, Flag, GitCompareArrows, Link2, Timer, TimerReset } from 'lucide-react'
import { useState } from 'react'
import { modeName } from '../components/format'
import type { Mode } from '../engine/types'
import { startSession } from '../store/sessionRuntime'
import { benchmarkSeed, drillTrials } from '../training/scenarios'

const drills = [
  { mode: 'reaction', Icon: TimerReset, description: 'React to a single matching rank after an unpredictable wait.', note: '12 timed boards' },
  { mode: 'scanning', Icon: Eye, description: 'Find near and far matches, larger groups, competing ranks, or a board with no match.', note: '12 timed boards' },
  { mode: 'chain', Icon: Link2, description: 'Follow new matches as your own covers reveal them.', note: '12 chains' },
  { mode: 'race', Icon: Crosshair, description: 'Race your selected opponent for both cards in a single pair.', note: '12 races' },
  { mode: 'endurance', Icon: Timer, description: 'Play continuous full games and compare your response across the session.', note: 'Timed session' },
  { mode: 'benchmark', Icon: GitCompareArrows, description: 'Repeat the same seeded boards and compare your results across sessions.', note: `Seed ${benchmarkSeed}` },
] as const

export function Training({ onStart }: { onStart: () => void }) {
  const [minutes, setMinutes] = useState(3)
  const [pattern, setPattern] = useState(-1)
  const run = (mode: Mode) => {
    startSession({ mode, minutes, pattern: mode === 'scanning' ? pattern : undefined })
    onStart()
  }
  return <>
    <section className="page-heading"><div><h1>Training<span className="title-stop">.</span></h1>
      <p>Isolate a skill, race the opponent, or repeat a benchmark.</p></div></section>
    <div className="drill-grid">
      {drills.map(({ mode, Icon, description, note }) => <section className="panel drill" key={mode}>
        <div className="drill-top"><span className="square-icon"><Icon size={22} /></span><span>{note}</span></div>
        <h2>{modeName[mode]}</h2><p>{description}</p>
        {mode === 'endurance' && <label className="select-field">Duration<select value={minutes} onChange={event => setMinutes(Number(event.target.value))}>
          {[1, 3, 5, 10, 15, 30].map(value => <option key={value} value={value}>{value} min</option>)}
        </select></label>}
        {mode === 'scanning' && <label className="select-field">Board mix<select value={pattern} onChange={event => setPattern(Number(event.target.value))}>
          {['Mixed', 'Adjacent pairs', 'Distant pairs', 'Competing matches', 'Three of a kind', 'Four of a kind', 'No match'].map((name, index) =>
            <option key={name} value={index - 1}>{name}</option>)}
        </select></label>}
        <button className="button" onClick={() => run(mode)}>Start {mode === 'endurance' || mode === 'benchmark' ? 'session' : 'drill'} <ArrowUpRight size={16} /></button>
      </section>)}
    </div>
    <p className="helper"><Flag size={15} /> Scanning and Benchmark accept Space to submit “No match.” Each run has {drillTrials} trials.</p>
  </>
}
