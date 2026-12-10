import { Component, lazy, Suspense, type CSSProperties, type ReactNode } from 'react'
import { Club } from 'lucide-react'
import type { View } from '../engine/types'
import { labelKey } from '../input/keyboard'
import { imageFor } from './cardArt'
import { decks, positions } from './layout'

const GameScene = lazy(() => import('./GameScene'))
let graphics: boolean | undefined
function supportsGraphics() {
  if (graphics !== undefined) return graphics
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    graphics = Boolean(context)
    context?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { graphics = false }
  return graphics
}

class GraphicsBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

const coords = (x: number, y: number) => ({ '--x': x + '%', '--y': y + '%' }) as CSSProperties

function FlatCards({ view }: { view: View }) {
  return <div className="flat-cards" aria-hidden>
    {(['human', 'bot'] as const).map(actor => view.counts[actor] > 0 &&
      <img key={actor} style={coords(decks[actor].x, decks[actor].y)} className="flat-card draw-card" src={imageFor(undefined, actor)} alt="" />)}
    {view.board.map((slot, index) => slot && <img key={index} className="flat-card" style={coords(positions[index].x, positions[index].y)}
      src={imageFor(view.hidden[index] ? undefined : slot.card, slot.owner)} alt="" />)}
  </div>
}

export function Table({ view, keys, effects, onSlot, overlay = false, replay = false, children }: {
  view: View; keys: string[]; effects: boolean; onSlot?: (slot: number, time: number) => void
  overlay?: boolean; replay?: boolean; children?: ReactNode
}) {
  const fallback = <FlatCards view={view} />
  const active = Boolean(onSlot && view.phase === 'live')
  const matches = overlay ? new Set(view.matches.flatMap(match => match.targets.map(target => target.cardId))) : null
  return <div className={`table-shell ${effects ? 'table-effects' : ''}`}>
    <div className="table-felt">
      <div className="table-inset" aria-hidden />
      <div className="table-divider" aria-hidden><Club size={23} strokeWidth={1.25} /></div>
      <span className="table-side side-away">OPPONENT SIDE</span>
      <span className="table-side side-home">PLAYER SIDE</span>
      {positions.map(({ x, y }, index) => <div key={index} className="table-slot-guide" style={coords(x, y)} />)}
      {(['human', 'bot'] as const).map(actor => <div key={actor} className="pile-guide" style={coords(decks[actor].x, decks[actor].y)}>
        <span>{actor === 'human' ? 'YOUR DECK' : 'BOT DECK'}</span>
      </div>)}
      {supportsGraphics() ? <GraphicsBoundary fallback={fallback}>
        <Suspense fallback={fallback}><GameScene view={view} effects={effects} replay={replay} /></Suspense>
      </GraphicsBoundary> : fallback}
      {positions.map(({ x, y }, index) => {
        const card = view.hidden[index] ? undefined : view.board[index]?.card
        const label = labelKey(keys[index])
        return <div key={index} className="slot-controls" style={coords(x, y)}>
          <button className={`slot-hit ${card && matches?.has(card.id) ? 'replay-highlight' : ''}`}
            disabled={!active} aria-label={`${label}: ${card ? `${card.rank} of ${card.suit}` : 'face down'}`}
            onPointerDown={event => { if (event.button === 0) onSlot?.(index, event.timeStamp) }}
            onClick={event => { if (event.detail === 0) onSlot?.(index, event.timeStamp) }} />
          <kbd>{label}</kbd>
        </div>
      })}
      {children}
    </div>
  </div>
}
