let audio: AudioContext | undefined

export function unlockAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => undefined)
  } catch { /* Sound is optional. */ }
}

export function cardSound(bot: boolean) {
  if (!audio || audio.state !== 'running') return
  const time = audio.currentTime
  const oscillator = audio.createOscillator()
  const volume = audio.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(bot ? 230 : 330, time)
  oscillator.frequency.exponentialRampToValueAtTime(85, time + .045)
  volume.gain.setValueAtTime(.075, time)
  volume.gain.exponentialRampToValueAtTime(.001, time + .055)
  oscillator.connect(volume).connect(audio.destination)
  oscillator.start(time)
  oscillator.stop(time + .06)
}
