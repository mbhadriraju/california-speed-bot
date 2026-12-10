import type { Mode } from '../engine/types'

export const modeName: Record<Mode, string> = {
  standard: 'Standard Match', reaction: 'Reaction Time', scanning: 'Visual Scanning', chain: 'Chain Recognition',
  race: 'Race Drill', endurance: 'Endurance', benchmark: 'Benchmark',
}
export const clockText = (time: number) => {
  const seconds = Math.floor(time / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
export const ms = (time: number | null | undefined) => time == null ? '—' : `${Math.round(time)} ms`
