import { useEffect } from 'react'
import { usePreferences } from '../store/preferences'
import { passBoard, setPaused, submitSlot } from '../store/sessionRuntime'
import { useSession } from '../store/sessionStore'

export const labelKey = (code: string) => code.replace(/^(Key|Digit)/, '').replace('Arrow', '')

export function useGameKeyboard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const keydown = (event: KeyboardEvent) => {
      const target = event.target
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey ||
        (target instanceof HTMLElement && Boolean(target.closest('input, select, textarea, [contenteditable]')))) return
      const state = useSession.getState()
      if (!state.view || state.session) return
      if (event.code === 'Escape') {
        event.preventDefault()
        setPaused(!state.paused)
      } else if (event.code === 'Space' && ['scanning', 'benchmark'].includes(state.view.mode) && !(target instanceof HTMLButtonElement)) {
        event.preventDefault()
        passBoard()
      } else {
        const slot = usePreferences.getState().keys.indexOf(event.code)
        if (slot < 0) return
        event.preventDefault()
        submitSlot(slot, 'keyboard', event.timeStamp)
      }
    }
    const visibility = () => { if (document.hidden) setPaused(true) }
    document.addEventListener('keydown', keydown)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('keydown', keydown)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [active])
}
