"use client"

import { useSyncExternalStore } from "react"

function subscribe(notify: () => void) {
  window.addEventListener("scroll", notify, { passive: true })
  return () => window.removeEventListener("scroll", notify)
}

/** Verdadeiro depois que a página rolou mais que `threshold` pixels. No servidor, começa no topo. */
export function useScrolled(threshold = 160) {
  return useSyncExternalStore(
    subscribe,
    () => window.scrollY > threshold,
    () => false,
  )
}
