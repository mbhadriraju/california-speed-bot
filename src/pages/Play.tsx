import { Bot, ChevronRight, CircleHelp, Flag, Keyboard, Mouse, Pause, Play as PlayIcon, RotateCcw, Timer, User } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { defaultDifficulty, presets } from '../bot/difficulty'
import { clockText, modeName, ms } from '../components/format'
import { fullDeck } from '../engine/deck'
import type { Slot, View } from '../engine/types'
import { labelKey, useGameKeyboard } from '../input/keyboard'
import { Table } from '../rendering/Table'
import { usePreferences } from '../store/preferences'
import { passBoard, restartSession, setPaused, startSession, stopSession, submitSlot } from '../store/sessionRuntime'
import { useSession } from '../store/sessionStore'

const index = new Map(fullDeck().map(card => [card.id, card]))
const previewBoard: Slot[] = ['7-spades', 'K-hearts', '3-clubs', '9-diamonds', '5-hearts', '7-diamonds', 'J-spades', '3-hearts'].map((id, i) => ({
  card: index.get(id)!, owner: i < 4 ? 'bot' : 'human', depth: 1,
}))

export function Play({ onStats }: { onStats: () => void }) {
  const { view, paused, session, opponentProfile, storageError } = useSession(useShallow(state => ({
    view: state.view, paused: state.paused, session: state.session, opponentProfile: state.opponentProfile, storageError: state.storageError,
  })))
  const { difficulty, profiles, set, keys, effects, motor } = usePreferences()
  const [seed, setSeed] = useState('')
  const [showRules, setShowRules] = useState(false)
  const profile = [...presets, ...profiles].find(item => item.id === difficulty) ?? defaultDifficulty
  const demo = useMemo<View>(() => ({
    phase: 'waiting', board: previewBoard, hidden: Array(8).fill(false), counts: { human: 26, bot: 26 },
    matches: [], round: 0, trial: 0, trials: 0, winner: null, opponent: profile.name, mode: 'standard', seed: 0, feedback: '',
  }), [profile.name])
  const displayed = view ?? demo
  const drill = !!view && view.mode !== 'standard' && view.mode !== 'endurance'
  const versus = !drill || view.mode === 'race'
  const running = Boolean(view && !session)
  const terminal = displayed.phase === 'complete'
  useGameKeyboard(true)
  const seedValid = !seed.trim() || (Number.isInteger(Number(seed)) && Number(seed) >= 0 && Number(seed) <= 4294967295)
  const shownProfile = running && opponentProfile ? opponentProfile : profile
  const start = () => startSession({ mode: 'standard', seed: seed.trim() ? Number(seed) >>> 0 : undefined })
  const matchTitle = displayed.mode === 'standard' ? 'Match table' : modeName[displayed.mode]
  const waiting = view?.phase === 'waiting' && drill
  const progress = drill ? `Trial ${displayed.trial} / ${displayed.trials}`
    : view ? `Deal ${displayed.round}` : 'Table preview'
  const status = paused ? 'Paused' : session ? 'Complete' : view?.phase === 'collecting' ? 'Collecting'
    : view?.phase === 'dealing' ? 'Dealing' : waiting ? 'Stand by' : view?.phase === 'live' ? 'In play' : 'Ready to deal'

  return <>
    <section className="page-heading play-heading">
      <div>
        <div className="section-path"><span>TRAINING ROOM</span><ChevronRight size={11} /><span>PLAY</span></div>
        <h1>{matchTitle}<span className="title-stop">.</span></h1>
        <p>{drill ? 'Cover cards of the same rank as soon as you spot them.' : 'Spot matching ranks. Cover them first. Empty your deck to win.'}</p>
      </div>
      <div className="phase-badge" role="status"><i className={running && !paused ? 'signal-dot active' : 'signal-dot'} />{status}</div>
    </section>
    <div className="match-layout">
      <div className="match-area">
        <div className="scoreboard">
          <div className="score-entry"><div className="score-icon human-icon"><User size={17} /></div><div><strong>You</strong><small>{motor ? 'Simulated motor' : 'Direct input'}</small></div>
            <div className="score-count"><b>{String(displayed.counts.human).padStart(2, '0')}</b><small>CARDS</small></div></div>
          <div className="score-timer"><span><Timer size={14} /><Elapsed /></span><small>{progress}</small></div>
          <div className="score-entry score-bot"><div className="score-count"><b>{versus ? String(displayed.counts.bot).padStart(2, '0') : '—'}</b><small>{versus ? 'CARDS' : 'SOLO'}</small></div>
            <div><strong>{versus ? 'Opponent' : 'Training'}</strong><small>{versus ? displayed.opponent : modeName[displayed.mode]}</small></div>
            <div className="score-icon"><Bot size={18} /></div></div>
        </div>
        <Table view={displayed} keys={keys} effects={effects} onSlot={running && !paused ? (slot, time) => submitSlot(slot, 'pointer', time) : undefined}>
          {paused && <div className="table-cover"><div><Pause size={25} /><h2>Match paused</h2><button className="button primary" onClick={() => setPaused(false)}><PlayIcon size={15} /> Resume</button></div></div>}
          {waiting && !paused && <div className="table-message"><Timer size={16} />{displayed.feedback || 'Wait for the deal…'}</div>}
          {terminal && session && <div className="table-cover"><div><Flag size={25} /><h2>{session.winner === 'human' ? 'You win' : session.winner === 'bot' ? 'Opponent wins' : 'Session complete'}</h2>
            <p>{session.human.placed} covers · {ms(session.human.median)} median response</p>
            <button className="button primary" onClick={onStats}>View statistics <ChevronRight size={15} /></button></div></div>}
        </Table>
        <div className="table-footer">
          <span><Mouse size={14} /> Click or tap a card <i /> <Keyboard size={15} /> Use mapped keys</span>
          {drill && ['scanning', 'benchmark'].includes(displayed.mode) && running && <button className="button compact" onClick={passBoard} disabled={displayed.phase !== 'live' || paused || displayed.counts.human < 22}>No match <kbd>Space</kbd></button>}
          {!drill && <span>2 × 4 shared piles</span>}
        </div>
      </div>
      <aside className="match-sidebar">
        <section className="panel control-panel">
          <h2><Flag size={16} /> Match control</h2>
          <div className="panel-content">
            <label htmlFor="match-opponent">Opponent difficulty</label>
            <select id="match-opponent" disabled={running} value={difficulty} onChange={event => set({ difficulty: event.target.value })}>
              {[...presets, ...profiles].map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
            {versus && <dl className="opponent-timing">
              <div><dt>Recognition</dt><dd>{Math.round(Math.max(shownProfile.minimum, shownProfile.recognition - shownProfile.variability))}–{Math.round(Math.max(shownProfile.minimum, shownProfile.recognition + shownProfile.variability))} ms</dd></div>
              <div><dt>Placement</dt><dd>{Math.round(shownProfile.placement - shownProfile.placementSpread)}–{Math.round(shownProfile.placement + shownProfile.placementSpread)} ms</dd></div>
              <div><dt>Match detection</dt><dd>{shownProfile.accuracy}%</dd></div>
            </dl>}
            {!view && <details className="seed-field"><summary>Use a deck seed</summary><label htmlFor="match-seed">Deck seed</label><input id="match-seed" type="number" min="0" max="4294967295" placeholder="Random" value={seed} onChange={event => setSeed(event.target.value)} /></details>}
            {!running ? <button className="button primary start-button w-full" onClick={start} disabled={!seedValid}><PlayIcon size={17} fill="currentColor" /> {view ? 'New match' : 'Start match'} <ChevronRight size={16} className="ml-auto" /></button>
              : <div className="stack-actions"><button className="button primary" onClick={() => setPaused(!paused)}>{paused ? <PlayIcon size={15} /> : <Pause size={15} />}{paused ? 'Resume' : 'Pause'}</button>
                <button className="button" onClick={restartSession} title="Restart with the same seed"><RotateCcw size={15} /> Restart</button>
                <button className="button subtle" onClick={stopSession}>Leave session</button></div>}
            {storageError && <p role="status" className="muted">{storageError}</p>}
          </div>
        </section>
        <section className="panel key-panel">
          <h2><Keyboard size={17} /> Keyboard layout</h2>
          <div className="panel-content">
            <div className="keyboard-map">
              {keys.map((code, i) => <kbd key={i}>{labelKey(code)}</kbd>)}
            </div>
            <p className="muted">One key per pile. Press quickly to cover every card in a match.</p>
          </div>
        </section>
        <button className="rules-link" aria-expanded={showRules} onClick={() => setShowRules(!showRules)}><CircleHelp size={16} /> California Speed rules <ChevronRight size={14} /></button>
        {showRules && <div className="rules-content">Cover all cards of an equal rank, across either row. Both sides play at once. When matches run out, each side collects its row and redeals. Empty your draw pile to win. <a href="https://www.pagat.com/patience/california_speed.html" target="_blank" rel="noreferrer">Read Pagat’s rules</a>.</div>}
      </aside>
    </div>
  </>
}

function Elapsed() {
  const elapsed = useSession(state => state.elapsed)
  return <>{clockText(elapsed)}</>
}
