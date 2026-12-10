import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaultDifficulty, type Difficulty } from '../bot/difficulty'

export const defaultKeys = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyF']
type Preferences = {
  keys: string[]
  difficulty: string
  profiles: Difficulty[]
  adaptive: boolean
  motor: boolean
  motorDelay: number
  effects: boolean
  sounds: boolean
  set: (changes: Partial<Omit<Preferences, 'set'>>) => void
}

export const usePreferences = create<Preferences>()(persist(set => ({
  keys: defaultKeys,
  difficulty: defaultDifficulty.id,
  profiles: [],
  adaptive: false,
  motor: false,
  motorDelay: 110,
  effects: true,
  sounds: false,
  set,
}), { name: 'california-speed-preferences-v1' }))
