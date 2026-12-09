"use client"

import { useSyncExternalStore } from "react"
import type { FeedRequestContext } from "@/lib/feed-analytics"

/**
 * Quem a conta passou a seguir (ou deixou) nesta visita, por @apelido. O mesmo autor aparece em várias figurinhas do
 * modo Assistir e na página do perfil: seguir numa muda o botão em todas.
 */
const changed = new Map<string, boolean>()
const listeners = new Set<() => void>()
const latest = new Map<string, number>()
let sequence = 0

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function set(handle: string, following: boolean) {
  changed.set(handle, following)
  for (const listener of listeners) listener()
}

/** Se a conta segue o @apelido: o que mudou nesta visita ou, sem mudança, o que veio do servidor. */
export function useFollowing(handle: string, initial: boolean): boolean {
  const local = useSyncExternalStore(
    subscribe,
    () => changed.get(handle),
    () => undefined,
  )
  return local ?? initial
}

export type FollowResult = { result: "ok" | "login" | "error"; message?: string; followerCount?: number }

/** Segue ou deixa de seguir. Mostra na hora; se falhar, volta ao que era. */
export async function setFollowing(
  handle: string,
  current: boolean,
  next: boolean,
  context?: FeedRequestContext,
): Promise<FollowResult> {
  const request = ++sequence
  latest.set(handle, request)
  set(handle, next)
  try {
    const response = await fetch(`/api/perfis/${encodeURIComponent(handle)}/seguir`, {
      method: next ? "PUT" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contexto: context }),
      cache: "no-store",
    })
    const body = (await response.json().catch(() => ({}))) as { error?: string; following?: boolean; followerCount?: number }
    if (!response.ok) {
      if (latest.get(handle) === request) set(handle, current)
      return { result: response.status === 401 ? "login" : "error", message: body.error }
    }
    if (latest.get(handle) === request) set(handle, body.following === true)
    return { result: "ok", followerCount: body.followerCount }
  } catch {
    if (latest.get(handle) === request) set(handle, current)
    return { result: "error", message: navigator.onLine ? undefined : "Você está sem internet." }
  }
}
