import { create } from 'zustand'
import type { Difficulty } from '../bot/difficulty'
import type { View } from '../engine/types'
import type { Session } from '../analytics/sessionHistory'

export const useSession = create<{
  view: View | null; elapsed: number; paused: boolean; session: Session | null; opponentProfile: Difficulty | null; storageError: string
}>(() => ({ view: null, elapsed: 0, paused: false, session: null, opponentProfile: null, storageError: '' }))
