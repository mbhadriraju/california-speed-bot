import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera } from '@react-three/drei/core/OrthographicCamera.js'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { CanvasTexture, Group, PlaneGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Actor, Card, View } from '../engine/types'
import { textureFor } from './cardArt'
import { cardRatio, cardWidth, decks, positions } from './layout'

const base = new RoundedBoxGeometry(1, 1, .032, 2, .016)
const face = new PlaneGeometry(1, 1)
const width = 12
const scale = width * cardWidth / 100
const shadowArt = document.createElement('canvas')
shadowArt.width = shadowArt.height = 64
const shadowContext = shadowArt.getContext('2d')!
const feather = shadowContext.createRadialGradient(32, 32, 13, 32, 32, 31)
feather.addColorStop(0, '#0009')
feather.addColorStop(1, '#0000')
shadowContext.fillStyle = feather
shadowContext.fillRect(0, 0, 64, 64)
const shadow = new CanvasTexture(shadowArt)

function PhysicalCard({ card, owner, x, y, depth, down, collecting, animated, stagger = 0 }: {
  card?: Card; owner: Actor; x: number; y: number; depth: number; down: boolean
  collecting?: boolean; animated: boolean; stagger?: number
}) {
  const ref = useRef<Group>(null)
  const movement = useRef({ time: 0, fromX: x, fromY: y, toX: x, toY: y })
  const invalidate = useThree(state => state.invalidate)
  const size = useThree(state => state.size)
  const worldHeight = width * size.height / Math.max(1, size.width)
  const location = (percentX: number, percentY: number) => [(percentX / 100 - .5) * width, (.5 - percentY / 100) * worldHeight] as const
  const [px, py] = location(x, y)
  const deck = decks[owner]
  const [deckX, deckY] = location(deck.x, deck.y)
  const front = textureFor(card, owner)
  const back = textureFor(undefined, owner)

  useLayoutEffect(() => {
    const group = ref.current
    if (!group) return
    movement.current = {
      time: -stagger, fromX: collecting || !card || !down ? px : deckX,
      fromY: collecting || !card || !down ? py : deckY,
      toX: collecting ? deckX : px, toY: collecting ? deckY : py,
    }
    group.position.set(animated ? movement.current.fromX : movement.current.toX,
      animated ? movement.current.fromY : movement.current.toY, depth * .035)
    invalidate()
  // A face reveal updates the flip, while a distinct card ID starts a flight.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.id, collecting, animated, px, py, depth, deckX, deckY, invalidate, stagger])

  useLayoutEffect(() => {
    if (!down && !collecting) movement.current.time = 1
    invalidate()
  }, [down, collecting, invalidate])
  useFrame((_, delta) => {
    const group = ref.current
    if (!group) return
    const state = movement.current
    state.time += Math.min(delta, .04)
    const t = animated ? Math.min(1, Math.max(0, state.time / (stagger ? .19 : .108))) : 1
    const s = 1 - (1 - t) ** 3
    const angle = down ? Math.PI : 0
    const oldAngle = group.rotation.y
    // The front snaps open on the committed reveal frame so its index is readable immediately.
    group.rotation.y = down && animated ? oldAngle + (angle - oldAngle) * .55 : angle
    group.position.set(state.fromX + (state.toX - state.fromX) * s,
      state.fromY + (state.toY - state.fromY) * s,
      depth * .035 + (animated && t < 1 ? Math.sin(Math.PI * t) * .32 : 0))
    if (t < 1 || Math.abs(angle - group.rotation.y) > .008) invalidate()
  })

  return <>
    {animated && card && <mesh geometry={face} position={[px + .045, py - .052, .009]} scale={[scale * 1.65, scale * cardRatio * 1.45, 1]}>
      <meshBasicMaterial map={shadow} transparent depthWrite={false} />
    </mesh>}
    <group ref={ref} rotation={[0, down ? Math.PI : 0, 0]} scale={[scale, scale * cardRatio, 1]}>
    <mesh geometry={base}><meshStandardMaterial color="#d4ccbb" roughness={.78} /></mesh>
    <mesh geometry={face} position={[0, 0, .017]} renderOrder={depth * 2 + 2}>
      <meshBasicMaterial map={front} transparent alphaTest={.4} toneMapped={false} />
    </mesh>
    <mesh geometry={face} position={[0, 0, -.017]} rotation={[0, Math.PI, 0]} renderOrder={depth * 2 + 2}>
      <meshBasicMaterial map={back} transparent alphaTest={.4} toneMapped={false} />
    </mesh>
    </group>
  </>
}

export default function GameScene({ view, effects, replay }: { view: View; effects: boolean; replay: boolean }) {
  const dpr = useMemo<[number, number]>(() => effects ? [1, 1.75] : [1, 1.25], [effects])
  return <Canvas className="game-canvas" frameloop="demand" dpr={dpr} gl={{ antialias: effects, alpha: true }} aria-hidden>
    <Camera />
    <ambientLight intensity={1.45} />
    <directionalLight position={[-4, 6, 8]} intensity={2.1} />
    {(['bot', 'human'] as const).map(actor => view.counts[actor] > 0 &&
      <group key={actor}>
        {[0, 1, 2].map(layer => <PhysicalCard key={layer} owner={actor} x={decks[actor].x + layer * .12}
          y={decks[actor].y - layer * .26} depth={layer + 1} down animated={false} />)}
      </group>
    )}
    {view.board.map((slot, index) => slot && <PhysicalCard key={index} card={slot.card} owner={slot.owner}
      {...positions[index]} depth={slot.depth + 3} down={view.hidden[index]} collecting={view.phase === 'collecting'}
      animated={effects && !replay} stagger={view.phase === 'dealing' ? (index % 4) * .055 : 0} />)}
  </Canvas>
}

function Camera() {
  const { size } = useThree()
  const height = width * size.height / Math.max(1, size.width)
  return <OrthographicCamera makeDefault manual position={[0, 0, 28]} near={.1} far={100}
    left={-width / 2} right={width / 2} top={height / 2} bottom={-height / 2} />
}
