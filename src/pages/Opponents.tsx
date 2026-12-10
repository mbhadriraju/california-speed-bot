import { Bot, Check, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { defaultDifficulty, presets, type Difficulty } from '../bot/difficulty'
import { usePreferences } from '../store/preferences'

type NumberKey = 'recognition' | 'variability' | 'minimum' | 'placement' | 'accuracy' | 'spatial' | 'recovery' | 'decisions' | 'strategy' | 'fatigue'
const parameters: { key: NumberKey; label: string; min: number; max: number; unit: string; info: string }[] = [
  { key: 'recognition', label: 'Average recognition time', min: 40, max: 3000, unit: 'ms', info: 'Center of the base scan distribution.' },
  { key: 'variability', label: 'Recognition variability', min: 0, max: 1500, unit: 'ms', info: 'Width of the bounded distribution on each side of the center.' },
  { key: 'minimum', label: 'Minimum recognition time', min: 20, max: 3000, unit: 'ms', info: 'Shortest possible base scan delay.' },
  { key: 'placement', label: 'Card placement speed', min: 20, max: 800, unit: 'ms', info: 'Average motor delay for a single placement.' },
  { key: 'accuracy', label: 'Match detection accuracy', min: 1, max: 100, unit: '%', info: 'Chance of noticing a match on one pass. Overlooked matches can be seen on a later pass.' },
  { key: 'spatial', label: 'Spatial scanning efficiency', min: 0, max: 100, unit: '%', info: 'Higher values reduce the recognition penalty for widely separated cards.' },
  { key: 'recovery', label: 'Recovery between matches', min: 0, max: 1200, unit: 'ms', info: 'Minimum break after a placement burst before the next decision.' },
  { key: 'decisions', label: 'Decision-making efficiency', min: 0, max: 100, unit: '%', info: 'Weights larger matches, reach distance, motor time, and recent rival movements.' },
  { key: 'strategy', label: 'Strategic placement preference', min: 0, max: 100, unit: '%', info: 'Preference for covering piles the rival will collect.' },
  { key: 'fatigue', label: 'Fatigue simulation', min: 0, max: 100, unit: '%', info: 'Maximum increase in recognition delay after three minutes of active game time.' },
]

export function Opponents() {
  const { difficulty, profiles, adaptive, set } = usePreferences()
  const [draft, setDraft] = useState<Difficulty | null>(null)
  const [message, setMessage] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const selected = [...presets, ...profiles].find(item => item.id === difficulty) ?? defaultDifficulty
  const add = () => {
    setDraft({ ...selected, id: crypto.randomUUID(), name: '' })
    setMessage('')
    setDeleteId(null)
  }
  const save = (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft?.name.trim()) return
    if (profiles.some(item => item.id !== draft.id && item.name.toLowerCase() === draft.name.trim().toLowerCase()) ||
      presets.some(item => item.name.toLowerCase() === draft.name.trim().toLowerCase())) {
      setMessage('A profile already uses that name.')
      return
    }
    if (draft.minimum > draft.recognition) {
      setMessage('Minimum recognition time must be at or below the average.')
      return
    }
    const updated = { ...draft, name: draft.name.trim(), placementSpread: Math.min(draft.placement * .28, draft.placement - 10) }
    set({ profiles: [...profiles.filter(item => item.id !== draft.id), updated], difficulty: draft.id })
    setDraft(null)
    setMessage(`Saved ${updated.name}.`)
  }
  return <>
    <section className="page-heading"><div><h1>Opponents<span className="title-stop">.</span></h1>
      <p>Choose a preset or tune perception, decision-making, and placement.</p></div>
      <button className="button primary" onClick={add}><Plus size={16} /> New profile</button></section>
    <div className="opponent-layout">
      <section className="panel"><h2><Bot size={18} /> Difficulty presets</h2>
        <div className="preset-list">{presets.map(item => <button key={item.id} className={difficulty === item.id ? 'selected' : ''}
          onClick={() => set({ difficulty: item.id })} aria-pressed={difficulty === item.id}>
          <span>{item.name}</span><small>{item.minimum}–{item.recognition + item.variability} ms</small>{difficulty === item.id && <Check size={16} />}
        </button>)}</div>
        <div className="panel-content"><p className="muted">Preset timings are simulation inputs. Human benchmarks require measured player data.</p></div>
      </section>
      <section className="panel"><h2><SlidersHorizontal size={17} /> Custom profiles</h2>
        <div className="panel-content">
          {!profiles.length && <p className="muted">No custom profiles saved.</p>}
          {profiles.map(item => <div className="profile-row" key={item.id}>
            <button className="button" aria-pressed={difficulty === item.id} onClick={() => set({ difficulty: item.id })}>{item.name}{difficulty === item.id && <Check size={15} />}</button>
            <button className="button compact" onClick={() => { setDraft({ ...item }); setMessage(''); setDeleteId(null) }}>Edit</button>
            <button className="button icon-only" aria-label={`Delete ${item.name}`} onClick={() => setDeleteId(item.id)}><Trash2 size={16} /></button>
            {deleteId === item.id && <div className="delete-confirm"><span>Delete {item.name}?</span>
              <button className="button compact" onClick={() => {
                set({ profiles: profiles.filter(profile => profile.id !== item.id), difficulty: difficulty === item.id ? defaultDifficulty.id : difficulty })
                if (draft?.id === item.id) setDraft(null)
                setDeleteId(null)
                setMessage('Profile deleted.')
              }}>Delete</button><button className="button compact" onClick={() => setDeleteId(null)}>Cancel</button></div>}
          </div>)}
          <label className="checkbox-field"><input type="checkbox" checked={adaptive} onChange={event => set({ adaptive: event.target.checked })} />
            <span><strong>Adaptive difficulty</strong><small>Adjusts timing before a game after three or more results against the selected profile. The opponent’s parameters are fixed throughout the game.</small></span></label>
          {message && <p role="status">{message}</p>}
        </div>
      </section>
    </div>
    {draft && <form className="panel editor" onSubmit={save}><h2><SlidersHorizontal size={17} /> {profiles.some(item => item.id === draft.id) ? 'Edit profile' : 'New profile'}</h2>
      <div className="panel-content">
        <label className="field" htmlFor="opponent-name">Profile name<input id="opponent-name" autoFocus required maxLength={28} value={draft.name}
          onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
        <div className="parameter-grid">{parameters.map(({ key, label, min, max, unit, info }) => {
          const update = (value: number) => setDraft({ ...draft, [key]: value })
          return <div className="parameter" key={key}><label htmlFor={`profile-${key}`}>{label}</label><p>{info}</p>
            <input aria-label={`${label} slider`} type="range" min={min} max={max} value={draft[key]} onChange={event => update(event.target.valueAsNumber)} />
            <div><input id={`profile-${key}`} type="number" required min={min} max={max} value={Number.isNaN(draft[key]) ? '' : draft[key]}
              onChange={event => update(event.target.valueAsNumber)} /> <span>{unit}</span></div>
          </div>
        })}</div>
        <label className="checkbox-field"><input type="checkbox" checked={draft.twoHanded} onChange={event => setDraft({ ...draft, twoHanded: event.target.checked })} />
          <span><strong>Two-handed placement</strong><small>Every other card shares the previous card’s motor burst.</small></span></label>
        {message && <p role="status">{message}</p>}
        <div className="button-row"><button className="button primary" type="submit">Save profile</button><button className="button" type="button" onClick={() => { setDraft(null); setMessage('') }}>Cancel</button></div>
      </div>
    </form>}
  </>
}
