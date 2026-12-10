import { Keyboard, Settings2, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { labelKey } from '../input/keyboard'
import { unlockAudio } from '../input/sound'
import { defaultKeys, usePreferences } from '../store/preferences'

export function Settings() {
  const { keys, set, effects, motor, motorDelay, sounds } = usePreferences()
  const [capture, setCapture] = useState<number | null>(null)
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (capture === null) return
    const listener = (event: KeyboardEvent) => {
      event.preventDefault()
      if (event.code !== 'Escape') {
        if (!/^(Key[A-Z]|Digit[0-9]|Arrow|Numpad[0-9])/.test(event.code)) {
          setFeedback('Choose a letter, number, or arrow key.')
          return
        }
        const updated = [...keys]
        const existing = updated.indexOf(event.code)
        if (existing >= 0) updated[existing] = updated[capture]
        updated[capture] = event.code
        set({ keys: updated })
        setFeedback(`Pile ${capture + 1} mapped to ${labelKey(event.code)}.`)
      }
      setCapture(null)
    }
    window.addEventListener('keydown', listener, true)
    return () => window.removeEventListener('keydown', listener, true)
  }, [capture, keys, set])
  return <>
    <section className="page-heading"><div><h1>Settings<span className="title-stop">.</span></h1><p>Set up your controls, timing, and table effects.</p></div></section>
    <div className="settings-grid">
      <section className="panel"><h2><Keyboard size={18} /> Key bindings</h2><div className="panel-content">
        <p className="muted">Select a pile, then press its new key. Duplicate keys swap positions.</p>
        <div className="key-editor">{keys.map((code, index) => <button key={index} onClick={() => setCapture(index)}
          className={`button ${capture === index ? 'primary' : ''}`} aria-label={`Remap pile ${index + 1}`}>
          <small>{index + 1}</small><kbd>{capture === index ? 'Press key' : labelKey(code)}</kbd></button>)}</div>
        <p className="muted" role="status">{capture !== null ? 'Listening. Escape cancels.' : feedback}</p>
        <button className="button" onClick={() => { set({ keys: defaultKeys }); setCapture(null); setFeedback('Default keys restored.') }}>Restore default keys</button>
      </div></section>
      <section className="panel"><h2><Settings2 size={18} /> Input and graphics</h2><div className="panel-content">
        <label className="checkbox-field"><input type="checkbox" checked={motor} onChange={event => set({ motor: event.target.checked })} />
          <span><strong>Simulate physical placement</strong><small>Add motor delay to each queued placement. First input and placement time are tracked separately.</small></span></label>
        {motor && <label className="field">Placement delay (ms)<input type="number" min="25" max="350" value={motorDelay}
          onChange={event => set({ motorDelay: Math.min(350, Math.max(25, event.target.valueAsNumber || 25)) })} /></label>}
        <label className="checkbox-field"><input type="checkbox" checked={effects} onChange={event => set({ effects: event.target.checked })} />
          <span><strong>Table effects</strong><small>Card motion, higher resolution, and tabletop shadows.</small></span></label>
        <label className="checkbox-field"><input type="checkbox" checked={sounds} onChange={event => { if (event.target.checked) unlockAudio(); set({ sounds: event.target.checked }) }} />
          <span><strong><Volume2 size={15} /> Placement sounds</strong><small>Play a short sound for each successful cover.</small></span></label>
      </div></section>
    </div>
  </>
}
