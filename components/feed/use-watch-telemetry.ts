"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { trackFeed } from "@/lib/analytics"
import { FEED_TIME_MIN_SECONDS, WatchClock, type FeedSpot } from "@/lib/feed-analytics"
import type { Sticker } from "@/lib/types"

/** Toque que liga o som e o play com som que vem dele: o que passar disso foi o autoplay. */
const TAP_TO_SOUND_MS = 1500

/**
 * Tempo e áudio de uma figurinha no modo Assistir:
 * - feed_figurinha_tempo quando ela sai da tela, a aba some ou a página fecha (com sendBeacon, pelo `track`), com o
 *   tempo na tela, o tempo com som, se ouviu até o fim e quantas voltas deu. Passou direto (menos de 1 s): nada.
 * - feed_audio_tocado no primeiro play com som de cada vez que ela fica na tela.
 * Devolve `onLoop` (o vídeo deu a volta) e `onSoundTap` (o toque que liga o som, para saber se foi toque ou autoplay).
 */
export function useWatchTelemetry({
  sticker,
  spot,
  active,
  attached,
  source,
  videoRef,
}: {
  sticker: Sticker
  spot: FeedSpot
  active: boolean
  attached: boolean
  source: string
  videoRef: RefObject<HTMLVideoElement | null>
}) {
  const [watch] = useState(() => new WatchClock())
  const played = useRef(false)
  const soundTapAt = useRef(0)
  // O evento sai com a figurinha e o lugar de agora, sem refazer os efeitos quando a lista cresce.
  const latest = useRef({ sticker, spot })
  useEffect(() => {
    latest.current = { sticker, spot }
  }, [sticker, spot])

  // Na tela: conta o tempo. Saindo (outra figurinha, fechar, aba escondida, página fechando): manda o resumo.
  useEffect(() => {
    if (!active) return
    played.current = false
    const flush = () => {
      const summary = watch.finish(performance.now())
      if (summary.segundos_visivel < FEED_TIME_MIN_SECONDS) return
      trackFeed("feed_figurinha_tempo", latest.current.sticker, latest.current.spot, {
        ...summary,
        duracao_audio: latest.current.sticker.duration,
      })
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush()
      else watch.show(performance.now())
    }
    if (document.visibilityState !== "hidden") watch.show(performance.now())
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pagehide", flush)
    return () => {
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("pagehide", flush)
      flush()
    }
  }, [active, watch])

  // Som tocando: o vídeo está tocando e sem mudo.
  useEffect(() => {
    const video = videoRef.current
    if (!active || !attached || !video) return
    const sync = () => {
      const on = !video.paused && !video.muted
      watch.audio(on, performance.now())
      if (on && watch.audible && !played.current) {
        played.current = true
        const tapped = performance.now() - soundTapAt.current < TAP_TO_SOUND_MS
        trackFeed("feed_audio_tocado", latest.current.sticker, latest.current.spot, {
          iniciado_por: tapped ? "toque" : "autoplay",
          duracao_audio: latest.current.sticker.duration,
        })
      }
    }
    sync()
    video.addEventListener("playing", sync)
    video.addEventListener("pause", sync)
    video.addEventListener("volumechange", sync)
    return () => {
      video.removeEventListener("playing", sync)
      video.removeEventListener("pause", sync)
      video.removeEventListener("volumechange", sync)
      watch.audio(false, performance.now())
    }
  }, [active, attached, source, videoRef, watch])

  const onLoop = useCallback((withSound: boolean) => watch.loop(withSound), [watch])
  const onSoundTap = useCallback(() => {
    soundTapAt.current = performance.now()
  }, [])

  return { onLoop, onSoundTap }
}
