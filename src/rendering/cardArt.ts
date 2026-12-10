import { CanvasTexture, SRGBColorSpace, type Texture } from 'three'
import { fullDeck } from '../engine/deck'
import type { Actor, Card, Rank, Suit } from '../engine/types'

const symbols: Record<Suit, string> = { spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦' }
const pipMap: Partial<Record<Rank, number[][]>> = {
  '2': [[.5, .25], [.5, .75]],
  '3': [[.5, .24], [.5, .5], [.5, .76]],
  '4': [[.32, .26], [.68, .26], [.32, .74], [.68, .74]],
  '5': [[.32, .26], [.68, .26], [.5, .5], [.32, .74], [.68, .74]],
  '6': [[.32, .24], [.68, .24], [.32, .5], [.68, .5], [.32, .76], [.68, .76]],
  '7': [[.32, .24], [.68, .24], [.5, .37], [.32, .5], [.68, .5], [.32, .76], [.68, .76]],
  '8': [[.32, .23], [.68, .23], [.5, .365], [.32, .5], [.68, .5], [.5, .635], [.32, .77], [.68, .77]],
  '9': [[.32, .21], [.68, .21], [.32, .405], [.68, .405], [.5, .5], [.32, .595], [.68, .595], [.32, .79], [.68, .79]],
  '10': [[.32, .21], [.68, .21], [.5, .305], [.32, .405], [.68, .405], [.32, .595], [.68, .595], [.5, .695], [.32, .79], [.68, .79]],
}

type Art = { canvas: HTMLCanvasElement; texture: Texture; url?: string }
const art = new Map<string, Art>()
const width = 240, height = 336
function drawCard(card?: Card, owner?: Actor): Art {
  const key = card?.id ?? `back-${owner}`
  const existing = art.get(key)
  if (existing) return existing
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.beginPath()
  ctx.roundRect(0, 0, width, height, 12)
  ctx.clip()
  ctx.fillStyle = '#f5f2e9'
  ctx.fillRect(0, 0, width, height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (card) {
    const red = card.suit === 'hearts' || card.suit === 'diamonds'
    const ink = red ? '#a42630' : '#171a18'
    ctx.fillStyle = ink
    const corner = () => {
      ctx.font = 'bold 42px Georgia'
      ctx.fillText(card.rank, 32, 35)
      ctx.font = '31px Georgia'
      ctx.fillText(symbols[card.suit], 32, 65)
    }
    corner()
    ctx.save()
    ctx.translate(width, height)
    ctx.rotate(Math.PI)
    corner()
    ctx.restore()
    const pips = pipMap[card.rank]
    if (pips) {
      ctx.font = '45px Georgia'
      for (const [x, y] of pips) {
        ctx.save()
        ctx.translate(x * width, y * height)
        if (y > .5) ctx.rotate(Math.PI)
        ctx.fillText(symbols[card.suit], 0, 0)
        ctx.restore()
      }
    } else if (card.rank === 'A') {
      ctx.font = '123px Georgia'
      ctx.fillText(symbols[card.suit], width / 2, height / 2 + 4)
    } else {
      drawCourt(ctx, card, ink)
    }
  } else {
    const color = owner === 'bot' ? '#444d4a' : '#184e39'
    ctx.fillStyle = color
    ctx.beginPath(); ctx.roundRect(10, 10, width - 20, height - 20, 8); ctx.fill()
    ctx.save(); ctx.clip()
    ctx.strokeStyle = '#a8b9aa55'
    ctx.lineWidth = 1
    for (let offset = -height; offset < width + height; offset += 11) {
      ctx.beginPath(); ctx.moveTo(offset, 0); ctx.lineTo(offset + height, height); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(offset, 0); ctx.lineTo(offset - height, height); ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle = '#afbaaa'
    ctx.lineWidth = 2
    ctx.strokeRect(23, 23, width - 46, height - 46)
    ctx.beginPath()
    ctx.moveTo(120, 107); ctx.lineTo(181, 168); ctx.lineTo(120, 229); ctx.lineTo(59, 168); ctx.closePath()
    ctx.fillStyle = color; ctx.fill(); ctx.stroke()
    ctx.font = 'bold 34px monospace'; ctx.fillStyle = '#e4e7db'; ctx.fillText('CS', 120, 170)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const asset = { canvas, texture }
  art.set(key, asset)
  return asset
}

function drawCourt(ctx: CanvasRenderingContext2D, card: Card, ink: string) {
  const gold = '#b68541'
  const robe = card.suit === 'hearts' || card.suit === 'diamonds' ? '#a42630' : '#264946'
  const half = () => {
    ctx.fillStyle = '#f0ddae'
    ctx.fillRect(63, 56, 114, 112)
    ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.strokeRect(63, 56, 114, 112)
    ctx.fillStyle = robe
    ctx.beginPath()
    ctx.moveTo(68, 167); ctx.lineTo(76, 139); ctx.lineTo(106, 122); ctx.lineTo(138, 124)
    ctx.lineTo(165, 140); ctx.lineTo(175, 167); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#dcb58a'
    ctx.beginPath()
    ctx.ellipse(120, 105, 18, 25, -.15, 0, 2 * Math.PI)
    ctx.fill(); ctx.stroke()
    ctx.fillStyle = gold
    ctx.beginPath()
    ctx.moveTo(100, 95); ctx.lineTo(97, 73); ctx.lineTo(109, 82); ctx.lineTo(121, card.rank === 'J' ? 74 : 65)
    ctx.lineTo(130, 81); ctx.lineTo(144, 72); ctx.lineTo(139, 95); ctx.closePath(); ctx.fill(); ctx.stroke()
    ctx.strokeStyle = ink
    ctx.beginPath(); ctx.moveTo(109, 103); ctx.lineTo(115, 103); ctx.moveTo(125, 103); ctx.lineTo(132, 104)
    ctx.moveTo(116, 117); ctx.lineTo(125, 119); ctx.stroke()
    ctx.fillStyle = gold; ctx.fillRect(83, 149, 71, 4); ctx.fillRect(93, 157, 54, 3)
    ctx.font = '23px Georgia'; ctx.fillStyle = ink; ctx.fillText(symbols[card.suit], 155, 83)
  }
  half()
  ctx.save(); ctx.translate(width, height); ctx.rotate(Math.PI); half(); ctx.restore()
}

export const textureFor = (card?: Card, actor?: Actor) => drawCard(card, actor).texture
export function imageFor(card?: Card, actor?: Actor) {
  const asset = drawCard(card, actor)
  return asset.url ??= asset.canvas.toDataURL()
}
export function preloadCards() {
  for (const card of fullDeck()) drawCard(card)
  drawCard(undefined, 'human')
  drawCard(undefined, 'bot')
}
