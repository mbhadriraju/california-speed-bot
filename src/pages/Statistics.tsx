import { Activity, BarChart3, ChevronRight, Download, Film, Gauge, History, Play, Target, Trophy, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { mean, percentile } from '../analytics/metrics'
import { replayFrame } from '../analytics/replay'
import { download, sessionsCsv, type Session, type SessionOverview } from '../analytics/sessionHistory'
import { readReplay, useHistory } from '../analytics/storage'
import { clockText, modeName, ms } from '../components/format'
import { labelKey } from '../input/keyboard'
import type { Setup } from '../store/sessionRuntime'
import { Table } from '../rendering/Table'
import { usePreferences } from '../store/preferences'
import { useSession } from '../store/sessionStore'

function Replay({ session, close }: { session: Session; close: () => void }) {
  const [time, setTime] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [running, setRunning] = useState(false)
  const [overlay, setOverlay] = useState(false)
  const keys = usePreferences(state => state.keys)
  const frame = useMemo(() => replayFrame(session.events, time), [session.events, time])
  useEffect(() => {
    if (!running) return
    let frameId = 0
    let last = performance.now()
    const update = (now: number) => {
      const step = Math.max(0, Math.min(100, now - last)) * speed
      last = now
      setTime(current => Math.min(session.duration, current + step))
      frameId = requestAnimationFrame(update)
    }
    frameId = requestAnimationFrame(update)
    return () => cancelAnimationFrame(frameId)
  }, [running, speed, session.duration])
  const atEnd = time >= session.duration
  useEffect(() => { if (atEnd) setRunning(false) }, [atEnd])
  return <section className="panel replay-panel"><h2><Film size={17} /> Replay · {modeName[session.mode]}
    <button className="button icon-only ml-auto" onClick={close} aria-label="Close replay"><X size={18} /></button></h2>
    <div className="panel-content">
      {frame.view ? <Table view={frame.view} keys={keys} effects={false} replay overlay={overlay} /> : <div className="replay-wait">Waiting for the first deal</div>}
      <div className="replay-controls">
        <button className="button" onClick={() => { if (atEnd) setTime(0); setRunning(!running) }}>{running ? 'Pause' : 'Play'}</button>
        <span>{clockText(time)} / {clockText(session.duration)}</span>
        <input type="range" aria-label="Replay position" min={0} max={Math.max(1, session.duration)} value={time}
          onChange={event => setTime(event.target.valueAsNumber)} />
        <select aria-label="Replay speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}>
          {[.25, .5, 1, 2].map(value => <option key={value} value={value}>{value}×</option>)}
        </select>
        <label className="inline-check"><input type="checkbox" checked={overlay} onChange={event => setOverlay(event.target.checked)} /> Match overlay</label>
      </div>
      {overlay && <p className="muted">{frame.decision?.explanation ?? 'Bot decisions appear here during playback.'}</p>}
      <p className="muted">Initial seed {session.seed}</p>
    </div>
  </section>
}

function Distribution({ samples }: { samples: number[] }) {
  if (!samples.length) return <p className="empty-chart">No successful first inputs in this session.</p>
  const bucket = Math.max(50, Math.ceil(Math.max(0, ...samples) / 450) * 50)
  const bins = Array.from({ length: 9 }, (_, index) => samples.filter(value => index === 8 ? value >= index * bucket : Math.floor(value / bucket) === index).length)
  const max = Math.max(1, ...bins)
  return <div className="histogram" role="img" aria-label="Histogram of first input times">
    {bins.map((count, i) => <div key={i} className="histogram-bin" title={`${i * bucket}–${(i + 1) * bucket} ms: ${count} responses`}>
      <div><b style={{ height: `${count / max * 100}%` }} /><small>{count || ''}</small></div>
      <span>{i * bucket}</span></div>)}<span className="axis-unit">ms</span>
  </div>
}

function Trend({ sessions, mode }: { sessions: SessionOverview[]; mode: SessionOverview['mode'] }) {
  const data = sessions.filter(item => item.mode === mode && item.human.median !== null).slice(0, 12).reverse()
  if (data.length < 2) return <p className="empty-chart">Complete two {modeName[mode]} sessions with valid responses to see a trend.</p>
  const min = Math.min(...data.map(item => item.human.median!))
  const max = Math.max(min + 1, ...data.map(item => item.human.median!))
  const points = data.map((item, i) => [12 + i * 310 / (data.length - 1), 99 - (item.human.median! - min) / (max - min) * 86])
  return <div className="trend"><svg viewBox="0 0 334 112" aria-label={`Median response trend from ${ms(data[0].human.median)} to ${ms(data.at(-1)?.human.median)}`} role="img">
    <path d="M12 13H322 M12 56H322 M12 99H322" stroke="#343a33" fill="none" />
    <polyline points={points.map(([x, y]) => x + ',' + y).join(' ')} stroke="var(--accent)" strokeWidth="2" fill="none" />
    {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="var(--accent)"><title>{ms(data[i].human.median)}</title></circle>)}
  </svg><span>{ms(data[0].human.median)} → {ms(data.at(-1)?.human.median)}</span></div>
}

const outcome = (session: SessionOverview) => session.winner === 'human' ? 'Win' : session.winner === 'bot' ? 'Loss'
  : session.human.trials ? `${session.human.correctTrials}/${session.human.trials}` : 'Complete'

export function Statistics({ onTrain }: { onTrain: (setup?: Setup) => void }) {
  const sessions = useHistory(state => state.sessions)
  const latest = useSession(state => state.session)
  const keys = usePreferences(state => state.keys)
  const [selected, setSelected] = useState<string | null>(latest?.id ?? null)
  const [replay, setReplay] = useState<Session | null>(null)
  const [notice, setNotice] = useState('')
  const item = sessions.find(session => session.id === selected) ?? sessions[0]
  const summary = item?.human
  const replaySession = async (id: string, exportJson = false) => {
    setNotice('')
    try {
      const data = latest?.id === id ? latest : await readReplay(id)
      if (!data) { setNotice('Replay data for this session is unavailable.'); return }
      if (exportJson) download(JSON.stringify(data, null, 2), `california-speed-${data.seed}.json`, 'application/json')
      else setReplay(data)
    } catch { setNotice('Could not open replay data on this browser.') }
  }
  const winRates = [...new Set(sessions.filter(data => data.mode === 'standard').map(data => data.opponent?.name ?? 'Opponent'))].map(name => {
    const games = sessions.filter(data => data.mode === 'standard' && data.opponent?.name === name)
    const losses = games.filter(data => data.winner === 'bot')
    return { name, games: games.length, wins: games.filter(data => data.winner === 'human').length,
      remaining: mean(losses.flatMap(data => typeof data.humanRemaining === 'number' ? [data.humanRemaining] : [])) }
  })
  const best = percentile(sessions.flatMap(data => data.human.best === null ? [] : [data.human.best]), 0)
  const fastestMedian = percentile(sessions.flatMap(data => data.human.median === null ? [] : [data.human.median]), 0)
  const near = summary?.byDistance.Near ?? []
  const far = summary?.byDistance.Far ?? []
  const distanceGap = (mean(far) ?? 0) - (mean(near) ?? 0)
  const weakness = near.length >= 3 && far.length >= 3 && distanceGap > 80
    ? { title: `Far matches took ${Math.round(distanceGap)} ms longer on average.`, drill: 'Visual Scanning · Distant pairs', setup: { mode: 'scanning', pattern: 1 } as const }
    : summary && summary.invalid >= 3 ? { title: `${summary.invalid} invalid covers in this session.`, drill: 'Visual Scanning · Mixed', setup: { mode: 'scanning' } as const }
      : summary && summary.missed >= 3 ? { title: `${summary.missed} opportunities went unplayed.`, drill: 'Reaction Time', setup: { mode: 'reaction' } as const } : null
  return <>
    <section className="page-heading"><div><h1>Statistics<span className="title-stop">.</span></h1>
      <p>Review response times, placement accuracy, and completed sessions.</p></div>
      {!!sessions.length && <div className="button-row"><button className="button" onClick={() => download(sessionsCsv(sessions), 'california-speed-sessions.csv', 'text/csv')}><Download size={15} /> Export CSV</button>
        <button className="button" onClick={() => download(JSON.stringify(sessions, null, 2), 'california-speed-sessions.json', 'application/json')}><Download size={15} /> Export JSON</button></div>}
    </section>
    {!item || !summary ? <section className="panel empty-state"><BarChart3 size={31} /><h2>No completed sessions</h2><p>Finish a match or drill to see results here.</p>
      <button className="button primary" onClick={() => onTrain()}><Play size={15} /> Open training</button></section> : <>
      {replay && <Replay key={replay.id} session={replay} close={() => setReplay(null)} />}
      <section className="session-strip"><label>Session<select value={item.id} onChange={event => setSelected(event.target.value)}>
        {sessions.map(data => <option key={data.id} value={data.id}>{modeName[data.mode]} · {new Date(data.date).toLocaleString()} · {outcome(data)}</option>)}
      </select></label>
        <button className="button" onClick={() => void replaySession(item.id)}><Film size={16} /> Replay</button>
        <button className="button" onClick={() => void replaySession(item.id, true)}><Download size={16} /> Session JSON</button>
      </section>
      {notice && <p role="status">{notice}</p>}
      <div className="stat-kpis">
        {[['Median first input', ms(summary.median)], ['Fastest response', ms(summary.best)], ['Cards per second', summary.cardsPerSecond.toFixed(2)],
          ['Contests won', summary.contested ? `${Math.round(summary.contestsWon / summary.contested * 100)}%` : '—']].map(([label, value]) =>
          <div className="panel stat-kpi" key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      <div className="stats-grid">
        <section className="panel"><h2><BarChart3 size={17} /> Response distribution</h2><div className="panel-content">
          <Distribution samples={summary.reactions} />
          <dl className="data-list"><div><dt>Average</dt><dd>{ms(summary.average)}</dd></div><div><dt>10th percentile</dt><dd>{ms(summary.p10)}</dd></div>
            <div><dt>90th percentile</dt><dd>{ms(summary.p90)}</dd></div></dl>
        </div></section>
        <section className="panel"><h2><Activity size={17} /> Median trend · {modeName[item.mode]}</h2><div className="panel-content">
          <Trend mode={item.mode} sessions={sessions} />
          <dl className="data-list">{item.mode === 'endurance' && summary.elapsedThirds.map((value, i) => <div key={i}><dt>{['Opening third', 'Middle third', 'Final third'][i]}</dt><dd>{ms(value)}</dd></div>)}</dl>
        </div></section>
        <section className="panel"><h2><Target size={17} /> Position heatmap</h2><div className="panel-content">
          <div className="heatmap">{summary.slots.map(({ count, times }, i) => <div key={i} style={{ background: `rgba(0, 230, 118, ${count / Math.max(1, ...summary.slots.map(slot => slot.count)) * .23})` }}>
            <kbd>{labelKey(keys[i])}</kbd><b>{count}</b><small>{ms(mean(times))}</small>
          </div>)}</div><p className="muted">Successful covers and average input time by pile.</p>
        </div></section>
        <section className="panel"><h2><Gauge size={17} /> Execution and accuracy</h2><div className="panel-content">
          <dl className="data-list">
            <div><dt>Matches per minute</dt><dd>{summary.matchesPerMinute.toFixed(1)}</dd></div>
            <div><dt>Onset to full cover</dt><dd>{ms(summary.completion)}</dd></div>
            <div><dt>Input to placement</dt><dd>{ms(summary.inputToCover)}</dd></div>
            {item.mode === 'chain' && <div><dt>Between chain inputs</dt><dd>{ms(summary.transition)}</dd></div>}
            <div><dt>Invalid placements</dt><dd>{summary.invalid}</dd></div>
            <div><dt>Missed opportunities</dt><dd>{summary.missed}</dd></div>
            <div><dt>Split contests</dt><dd>{summary.contestsTied}</dd></div>
          </dl>
        </div></section>
        <section className="panel"><h2><Target size={17} /> Match size and distance</h2><div className="panel-content"><dl className="data-list">
          {Object.entries(summary.bySize).map(([size, values]) => <div key={size}><dt>{size} cards · {values.length} responses</dt><dd>{ms(mean(values))}</dd></div>)}
          {Object.entries(summary.byDistance).map(([distance, values]) => <div key={distance}><dt>{distance} · {values.length} responses</dt><dd>{ms(mean(values))}</dd></div>)}
        </dl></div></section>
        <section className="panel"><h2><Gauge size={17} /> You and the opponent</h2><div className="panel-content">
          {item.opponent ? <dl className="data-list">
            <div><dt>Opponent</dt><dd>{item.opponent.name}</dd></div>
            <div><dt>Cards covered</dt><dd>{summary.placed} / {item.bot.placed}</dd></div>
            <div><dt>Median first input (you)</dt><dd>{ms(summary.median)}</dd></div>
            <div><dt>Median simulated recognition (bot)</dt><dd>{ms(percentile(item.bot.recognition, .5))}</dd></div>
            <div><dt>Decision to placement (bot)</dt><dd>{ms(item.bot.inputToCover)}</dd></div>
          </dl> : <p className="muted">Solo session.</p>}
        </div></section>
        <section className="panel"><h2><Trophy size={17} /> Personal records</h2><div className="panel-content"><dl className="data-list">
          <div><dt>Fastest first input</dt><dd>{ms(best)}</dd></div><div><dt>Best session median</dt><dd>{ms(fastestMedian)}</dd></div>
          {winRates.map(rate => <div key={rate.name}><dt>{rate.name} · {rate.games} played<br />Avg. cards at defeat {rate.remaining?.toFixed(1) ?? '—'}</dt>
            <dd>{Math.round(rate.wins / rate.games * 100)}% wins</dd></div>)}
        </dl></div></section>
        <section className="panel"><h2><Target size={17} /> Training focus</h2><div className="panel-content">
          <p>{weakness?.title ?? 'No clear weakness in this session. Repeat a benchmark to build a comparable baseline.'}</p>
          <button className="button" onClick={() => onTrain(weakness?.setup ?? { mode: 'benchmark' })}>{weakness?.drill ?? 'Start benchmark'} <ChevronRight size={15} /></button>
        </div></section>
      </div>
      <section className="panel history"><h2><History size={17} /> Match history</h2><div className="history-list">
        {sessions.map(data => <button key={data.id} className={data.id === item.id ? 'selected' : ''} onClick={() => setSelected(data.id)}>
          <span>{modeName[data.mode]}</span><span>{new Date(data.date).toLocaleDateString()}</span><span>{data.opponent?.name ?? 'Solo'}</span>
          <span>{outcome(data)}</span><span>{ms(data.human.median)}</span><ChevronRight size={14} /></button>)}
      </div></section>
    </>}
  </>
}

