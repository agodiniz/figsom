"use client"

import { useSyncExternalStore } from "react"
import type { Sticker } from "@/lib/types"

/**
 * Total de comentários mudado nesta visita, por figurinha: comentar na folha atualiza o botão do modo Assistir e da
 * prévia, que vieram com o total da página (como lib/reaction-store.ts faz com as reações).
 */
const counts = new Map<string, number>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setStickerCommentCount(id: string, count: number) {
  if (counts.get(id) === count) return
  counts.set(id, Math.max(0, count))
  for (const listener of listeners) listener()
}

export function useStickerCommentCount(sticker: Sticker) {
  const local = useSyncExternalStore(
    subscribe,
    () => counts.get(sticker.id),
    () => undefined,
  )
  return local ?? sticker.commentCount ?? 0
}

/** Pedidos de abrir a folha de comentários de fora do botão (a prévia embaixo do vídeo). */
const openers = new Set<(stickerId: string) => void>()

export function openStickerComments(stickerId: string) {
  for (const opener of openers) opener(stickerId)
}

/** O botão que abre a folha escuta os pedidos da sua figurinha. Devolve a função de parar. */
export function onOpenStickerComments(listener: (stickerId: string) => void) {
  openers.add(listener)
  return () => {
    openers.delete(listener)
  }
}
