/**
 * Três <video> reaproveitados pelo modo assistir (a figurinha atual, a anterior e a próxima).
 *
 * O Safari do iPhone só deixa um <video> tocar com som se esse mesmo elemento já tocou dentro de um toque da
 * pessoa. Um <video> novo, criado para a próxima figurinha, nasce bloqueado e toca mudo. Com os mesmos três
 * elementos sempre, basta liberar os três no toque que ligou o som: dali em diante todas tocam com som.
 */
export const VIDEO_SLOTS = 3

let pool: HTMLVideoElement[] | null = null

function createVideo() {
  const video = document.createElement("video")
  video.muted = true
  video.defaultMuted = true
  video.loop = true
  video.playsInline = true
  video.setAttribute("playsinline", "")
  video.setAttribute("webkit-playsinline", "")
  video.preload = "metadata"
  video.className = "absolute inset-0 size-full object-cover"
  return video
}

/** O <video> da vaga `index` (a posição da figurinha na lista). Vizinhas nunca dividem a mesma vaga. */
export function pooledVideo(index: number) {
  pool ??= Array.from({ length: VIDEO_SLOTS }, createVideo)
  return pool[index % VIDEO_SLOTS]
}

/**
 * Libera os três para tocar com som. Precisa rodar dentro do toque (ou tecla) da pessoa.
 * Os que estavam parados dão play e param na hora (ainda mudos): só o play dentro do toque já libera.
 */
export function unlockPooledVideos() {
  if (!pool) return
  for (const video of pool) {
    // O que já está tocando (mudo) também precisa do play dentro do toque, para poder ligar o som depois.
    const wasPaused = video.paused
    void video.play().catch(() => undefined)
    if (wasPaused) video.pause()
  }
}
