export const cardWidth = 10.6
export const cardRatio = 1.4
export const positions = Array.from({ length: 8 }, (_, slot) => ({
  x: 29 + slot % 4 * 14,
  y: slot < 4 ? 28 : 69,
}))
export const decks = { human: { x: 10.6, y: 69 }, bot: { x: 89.4, y: 28 } }
