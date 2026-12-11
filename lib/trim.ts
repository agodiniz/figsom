import { MIN_DURATION_SECONDS } from "./constants"
import { EDITOR_CLIP_SECONDS } from "./sticker-versions"

/**
 * Tira de corte do editor v4. A moldura (o recorte máximo) fica parada na tela e vale 5 s de figurinha, ou seja
 * 5 × velocidade segundos do vídeo original. Quem se mexe é a tira de quadros por baixo dela. As alças encurtam o
 * recorte por dentro da moldura, nunca alongam.
 *
 * Tudo em segundos do vídeo original:
 * - view: o tempo na borda esquerda da moldura (a rolagem da tira);
 * - start e end: o trecho escolhido, sempre com view <= start < end <= view + maxSpan.
 */
export type TrimState = { view: number; start: number; end: number }

/** Quanto do original cabe na moldura nessa velocidade (5 s de figurinha). */
export function maxSpan(speed: number, duration: number) {
  return Math.min(duration, EDITOR_CLIP_SECONDS * speed)
}

/** Menor recorte: 0,4 s de figurinha. */
export function minSpan(speed: number, duration: number) {
  return Math.min(MIN_DURATION_SECONDS * speed, duration)
}

/** Pixels por segundo do original: a moldura sempre mostra 5 s de figurinha. */
export function pixelsPerSecond(frameWidth: number, speed: number) {
  return frameWidth / (EDITOR_CLIP_SECONDS * speed)
}

export function initialTrim(duration: number): TrimState {
  return { view: 0, start: 0, end: Math.min(EDITOR_CLIP_SECONDS, duration) }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/**
 * Rola a tira. O trecho anda junto com a moldura e para nas pontas do vídeo. Devolve também quanto do pedido sobrou
 * além da ponta (em segundos), para o efeito elástico.
 */
export function scrollTrim(state: TrimState, delta: number, duration: number): { state: TrimState; overflow: number } {
  const lowest = -state.start
  const highest = duration - state.end
  const applied = clamp(delta, Math.min(0, lowest), Math.max(0, highest))
  return {
    state: { view: state.view + applied, start: state.start + applied, end: state.end + applied },
    overflow: delta - applied,
  }
}

/** Move uma alça. Ela fica dentro da moldura e do vídeo e respeita o recorte mínimo. */
export function moveHandle(
  state: TrimState,
  edge: "start" | "end",
  time: number,
  speed: number,
  duration: number,
): TrimState {
  const low = minSpan(speed, duration)
  const frameEnd = Math.min(duration, state.view + maxSpan(speed, duration))
  if (edge === "start") {
    const floor = Math.max(0, state.view)
    const start = clamp(time, floor, Math.max(floor, state.end - low))
    return { ...state, start }
  }
  const end = clamp(time, Math.min(frameEnd, state.start + low), frameEnd)
  return { ...state, end }
}

/**
 * Nova velocidade: a figurinha mantém a duração e o trecho do original cresce ou encolhe na mesma proporção (5 s a
 * 1x viram 10 s do original a 2x, que continuam saindo com 5 s). O início fica onde estava; se o trecho maior passar
 * do fim do vídeo, ele recua. A moldura passa a começar no início do trecho.
 */
export function changeSpeed(state: TrimState, previousSpeed: number, speed: number, duration: number): TrimState {
  const scaled = ((state.end - state.start) * speed) / previousSpeed
  const span = clamp(scaled, minSpan(speed, duration), maxSpan(speed, duration))
  const start = clamp(state.start, 0, Math.max(0, duration - span))
  return { view: start, start, end: start + span }
}

/** Seta do teclado na tira: rola 0,1 s. */
export const KEYBOARD_STEP_SECONDS = 0.1

/** A capa precisa ficar dentro do trecho; fora dele, vai para a ponta mais perto. */
export function clampCover(time: number, state: Pick<TrimState, "start" | "end">) {
  return clamp(time, state.start, Math.max(state.start, state.end - 0.05))
}

/**
 * Resistência do elástico: quanto mais passa da ponta, menos a tira anda. `distance` e o limite em pixels.
 */
export function rubberBand(distance: number, limit = 48) {
  if (distance === 0) return 0
  const sign = Math.sign(distance)
  const magnitude = Math.abs(distance)
  return sign * (limit * magnitude) / (magnitude + limit)
}

/** Dica sobre a tira: "1,4s a 6,4s". */
export function rangeLabel(start: number, end: number) {
  const format = (value: number) =>
    `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}s`
  return `${format(start)} a ${format(end)}`
}

/**
 * Quantos quadros a tira mostra: um a cada ~0,6 s do original, entre 6 e 40. Os quadros ficam presos ao tempo, não à
 * tela, então mudar a velocidade não pede quadros novos.
 */
export function stripFrameCount(duration: number) {
  return Math.round(clamp(Math.ceil(duration / 0.6), 6, 40))
}

export function stripFrameTimes(duration: number) {
  const count = stripFrameCount(duration)
  return Array.from({ length: count }, (_, index) => Math.min(Math.max(0, duration - 0.05), ((index + 0.5) * duration) / count))
}
