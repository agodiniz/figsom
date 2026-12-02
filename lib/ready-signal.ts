/**
 * Som curto e vibração quando a figurinha fica pronta, só no Android. O áudio precisa ser aberto no toque em
 * Exportar: depois da conversão o navegador já não deixa.
 */
export function armReadySignal() {
  const silent = { play() {}, cancel() {} }
  if (!/Android/i.test(navigator.userAgent)) return silent
  let context: AudioContext | null = null
  try {
    context = new AudioContext()
    void context.resume().catch(() => undefined)
  } catch {
    // Sem áudio, fica só a vibração.
  }
  const close = () => void context?.close().catch(() => undefined)
  return {
    play() {
      navigator.vibrate?.([50, 60, 110])
      if (!context || context.state !== "running") return close()
      const now = context.currentTime
      for (const [index, frequency] of [659, 988].entries()) {
        const at = now + index * 0.12
        const tone = context.createOscillator()
        const gain = context.createGain()
        tone.frequency.value = frequency
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
        tone.connect(gain).connect(context.destination)
        tone.start(at)
        tone.stop(at + 0.24)
        if (index === 1) tone.onended = close
      }
    },
    cancel: close,
  }
}
