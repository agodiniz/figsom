"use client"

import { useSyncExternalStore } from "react"
import type { FeedRequestContext } from "@/lib/feed-analytics"
import { TOP_REACTIONS, type Reaction } from "@/lib/reactions"
import type { Sticker } from "@/lib/types"

export type ReactionState = { mine: Reaction | null; count: number; top: Reaction[] }

/**
 * Reações feitas nesta visita, por figurinha. O modo Assistir desmonta as telas longe da atual e a grade guarda a
 * página que veio do servidor: sem isto, voltar numa figurinha mostraria a reação de antes do toque.
 */
const changed = new Map<string, ReactionState>()
const listeners = new Set<() => void>()
/** Último pedido de cada figurinha: a resposta de um toque antigo não desfaz um mais novo. */
const latest = new Map<string, number>()
let sequence = 0

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function set(id: string, state: ReactionState) {
  changed.set(id, state)
  for (const listener of listeners) listener()
}

export function initialReaction(sticker: Sticker): ReactionState {
  return { mine: sticker.myReaction ?? null, count: sticker.reactionCount ?? 0, top: sticker.topReactions ?? [] }
}

/** A reação da figurinha: a desta visita, se houver, ou a que veio com ela. */
export function useStickerReaction(sticker: Sticker): ReactionState {
  const local = useSyncExternalStore(
    subscribe,
    () => changed.get(sticker.id),
    () => undefined,
  )
  return local ?? initialReaction(sticker)
}

/** O que a tela mostra logo no toque, antes da resposta. */
export function predictReaction(state: ReactionState, next: Reaction | null): ReactionState {
  const count = Math.max(0, state.count + (next ? (state.mine ? 0 : 1) : state.mine ? -1 : 0))
  if (count === 0) return { mine: null, count: 0, top: [] }
  let top = state.top
  if (next && !top.includes(next)) top = [...top, next].slice(-TOP_REACTIONS)
  return { mine: next, count, top }
}

export type ReactResult = "ok" | "login" | "error"

/**
 * Reage (ou tira a reação, com null). Mostra na hora e acerta com a resposta; se falhar, volta ao que era.
 * `context` (superfície, posição, via) vai junto só para o evento do PostHog que o servidor manda.
 */
export async function setStickerReaction(
  sticker: Sticker,
  current: ReactionState,
  next: Reaction | null,
  context?: FeedRequestContext,
): Promise<{ result: ReactResult; message?: string }> {
  const id = sticker.id
  const request = ++sequence
  latest.set(id, request)
  set(id, predictReaction(current, next))
  try {
    const response = await fetch(`/api/stickers/${encodeURIComponent(id)}/reagir`, {
      method: next ? "PUT" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next ? { reaction: next, contexto: context } : { contexto: context }),
      cache: "no-store",
    })
    const body = (await response.json().catch(() => ({}))) as {
      error?: string
      myReaction?: Reaction | null
      reactionCount?: number
      topReactions?: Reaction[]
    }
    if (!response.ok) {
      if (latest.get(id) === request) set(id, current)
      return { result: response.status === 401 ? "login" : "error", message: body.error }
    }
    if (latest.get(id) === request) {
      set(id, { mine: body.myReaction ?? null, count: body.reactionCount ?? 0, top: body.topReactions ?? [] })
    }
    return { result: "ok" }
  } catch {
    if (latest.get(id) === request) set(id, current)
    return { result: "error", message: navigator.onLine ? undefined : "Você está sem internet." }
  }
}
